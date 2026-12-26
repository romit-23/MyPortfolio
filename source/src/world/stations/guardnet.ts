import * as THREE from "three";
import type { StationFactory } from "../types";
import { COLOR, clamp01, glow, label, lerp, light, rng, smooth, solid } from "../kit";

const FRAMES = 8, STREAM = 17;
const ENTER = -4.6; // where a frame meets the first layer
const CELL_X = 3.5, OUT_X = 7.6;
const STAGES = [{ layers: 3, n: 8, size: 5.4 }, { layers: 3, n: 6, size: 4.5 }, { layers: 9, n: 4, size: 3.5 }, { layers: 3, n: 3, size: 2.6 }]; // 3-3-9-3, as in the Tiny model
/** Example weights, only to show that attention is uneven. */
const WEIGHT = [0.12, 0.2, 0.42, 0.95, 0.72, 0.3, 0.16, 0.1];

/** A coarse mosaic: two block figures crossing a street. */
function frameTexture(k: number) {
  const W = 40, H = 28, c = document.createElement("canvas"), x = c.getContext("2d")!, r = rng(k + 7);
  c.width = W; c.height = H;
  for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) {
    const ground = j > 19, v = r() * 14;
    x.fillStyle = ground ? `rgb(${92 + v},${18 + v / 2},${20 + v / 2})` : `rgb(${46 + v + j * 2},${8 + v / 3},${18 + v / 3})`;
    x.fillRect(i, j, 1, 1);
  }
  x.fillStyle = "#6d1218"; x.fillRect(3, 4, 7, 16); x.fillRect(29, 2, 8, 18);
  x.fillStyle = "#c93a22"; for (let i = 0; i < 6; i++) x.fillRect(i % 2 ? 33 : 30, 4 + ((i / 2) | 0) * 4, 2, 2);
  const figure = (at: number, ink: string, step: number) => {
    x.fillStyle = ink;
    x.fillRect(at + 1, 3, 4, 4); x.fillRect(at, 8, 6, 8);
    x.fillRect(at + (step ? -1 : 1), 16, 2, 7); x.fillRect(at + (step ? 5 : 3), 16, 2, 7);
  };
  figure(5 + k * 0.8 | 0, "#fff3ea", k % 2); figure(25 - k * 0.8 | 0, "#ffb340", (k + 1) % 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter;
  return t;
}

export const create: StationFactory = (quality) => {
  const group = new THREE.Group(), rig = new THREE.Group();
  // The pipeline runs from back left to front right, so every plate shows its face.
  rig.rotation.y = -0.72; rig.position.set(0.9, 0, -0.6);
  group.add(rig);

  // Frames
  const plate = new THREE.BoxGeometry(0.09, 2.75, 3.85), picture = new THREE.PlaneGeometry(3.6, 2.5).rotateY(Math.PI / 2).translate(0.06, 0, 0);
  const rim = solid(COLOR.steel, COLOR.hot, 0.25);
  const pictures = Array.from({ length: FRAMES }, (_, k) => new THREE.MeshBasicMaterial({ map: frameTexture(k) }));
  const frames = Array.from({ length: STREAM }, (_, j) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(plate, rim), new THREE.Mesh(picture, pictures[j % FRAMES]));
    rig.add(g);
    return g;
  });

  // ConvNeXt-Tiny: 18 layers of cells, coarser and tighter with depth.
  const total = STAGES.reduce((s, a) => s + a.layers * a.n * a.n, 0);
  const cells = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), total);
  cells.frustumCulled = false;
  const depth = new Float32Array(total), tone = new Float32Array(total);
  const railGeo = new THREE.BoxGeometry(1, 1, 1), railMat = solid(COLOR.blood, COLOR.red, 0.35);
  const m = new THREE.Matrix4(), r = rng(11);
  let at = 0, layer = 0, x = -4.2;
  for (const s of STAGES) {
    const x0 = x, pitch = s.size / s.n;
    for (let l = 0; l < s.layers; l++, layer++, x += 0.24)
      for (let a = 0; a < s.n; a++) for (let b = 0; b < s.n; b++) {
        m.makeScale(0.11, pitch * 0.76, pitch * 0.76).setPosition(x, (a - (s.n - 1) / 2) * pitch, (b - (s.n - 1) / 2) * pitch);
        cells.setMatrixAt(at, m); depth[at] = layer / 17; tone[at++] = 0.35 + r() * 0.65;
      }
    for (const y of [-1, 1]) for (const z of [-1, 1]) { // corner rails tie a stage together
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.scale.set(x - x0 + 0.05, 0.1, 0.1); rail.position.set((x + x0) / 2 - 0.12, (y * s.size) / 2, (z * s.size) / 2);
      rig.add(rail);
    }
    x += 0.32;
  }
  const blockEnd = x - 0.5;
  rig.add(cells);

  // LSTM: one cell per frame, linked upward along time.
  const cellY = (i: number) => (i - (FRAMES - 1) / 2) * 1.14;
  const shells = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.62, 1.5), solid(COLOR.maroon, COLOR.blood, 0.7), FRAMES);
  const cores = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.26, 1.1), new THREE.MeshBasicMaterial(), FRAMES);
  const links = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.54, 0.16), new THREE.MeshBasicMaterial(), (FRAMES - 1) * 2);
  for (let i = 0; i < FRAMES; i++) {
    m.makeTranslation(CELL_X, cellY(i), 0); shells.setMatrixAt(i, m); cores.setMatrixAt(i, m);
    if (i < FRAMES - 1) for (const side of [0, 1]) links.setMatrixAt(i * 2 + side, m.makeTranslation(CELL_X, cellY(i) + 0.57, side ? 0.45 : -0.45)); // cell state and hidden state
  }
  rig.add(shells, cores, links);

  // Feeds from the network into each cell, then attention beams into one output.
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  const bar = (mesh: THREE.Mesh, ax: number, ay: number, bx: number, by: number) => {
    a.set(ax, ay, 0); b.set(bx, by, 0).sub(a);
    const len = b.length();
    mesh.scale.y = len; mesh.quaternion.copy(q.setFromUnitVectors(up, b.normalize())); mesh.position.copy(a).addScaledVector(b, len / 2);
  };
  const add = (radius: number, additive: boolean) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 8, 1, additive), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    rig.add(mesh); return mesh;
  };
  const feeds = WEIGHT.map((_, i) => { const f = add(0.022, false); f.material.color.copy(glow(COLOR.hot, 1)); bar(f, blockEnd, cellY(i) * 0.26, CELL_X - 0.5, cellY(i)); return f; });
  const beams = WEIGHT.map((w, i) => { const f = add(0.03 + w * 0.09, true); bar(f, CELL_X + 0.5, cellY(i), OUT_X - 0.5, 0); return f; });
  const output = new THREE.Mesh(new THREE.OctahedronGeometry(0.85), new THREE.MeshBasicMaterial());
  output.position.x = OUT_X;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.05, 8, 48), light(COLOR.white, 1.1));
  ring.position.x = OUT_X; ring.rotation.y = Math.PI / 2;
  rig.add(output, ring);

  // Pulses carried by the beams
  const PULSES = quality === "low" ? 2 : 5;
  const pulses = new THREE.InstancedMesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), light(COLOR.white, 2), FRAMES * PULSES);
  pulses.frustumCulled = false; rig.add(pulses);

  // Labels face the camera, so they live outside the rotated rig.
  rig.updateMatrix();
  const names = [["ConvNeXt-Tiny", -1.6, -3.5, 0], ["LSTM", CELL_X, 5.05, 0], ["Temporal attention", 7.2, -3.5, 0]].map(([text, lx, ly, lz]) => {
    const l = label(text as string, 0.72);
    l.position.set(lx as number, ly as number, lz as number).applyMatrix4(rig.matrix);
    l.renderOrder = 5; l.material.depthTest = false; group.add(l);
    return l;
  });

  const col = new THREE.Color(), dark = glow(COLOR.blood, 0.55), warm = glow(COLOR.red, 1), hot = glow(COLOR.amber, 1.9), cold = glow(COLOR.maroon, 1), beamCol = glow(COLOR.amber, 1.5), white = glow(COLOR.white, 1.12);

  return {
    group,
    update(p, t) {
      const run = smooth(0.12, 0.58, p) * FRAMES; // frames consumed so far
      frames.forEach((g, j) => {
        const slot = j - run; // 0 = at the first layer
        const back = Math.max(0, slot); // the queue climbs up and back, so each picture stays in view
        g.position.set(ENTER - slot * 1.3, back * 1.12 + Math.sin(t * 0.6 + j) * 0.05, back * 0.3);
        const s = smooth(-1.1, -0.2, slot) * (1 - smooth(3.4, 4.6, slot));
        g.visible = s > 0.01; g.scale.set(1, s, s);
      });

      const settled = smooth(0.54, 0.6, p), wave = (run % 1) * 1.5 - 0.25, moving = run > 0.02 && run < FRAMES - 0.02 ? 1 : 0;
      for (let i = 0; i < total; i++) {
        const d = depth[i] - wave, hit = moving * Math.exp(-d * d * 90) * tone[i];
        const rest = 0.5 + 0.5 * Math.sin(t * 0.9 + tone[i] * 40);
        col.copy(dark).lerp(warm, tone[i] * (0.45 + 0.3 * rest + 0.25 * settled)).lerp(hot, clamp01(hit + settled * (tone[i] > 0.9 ? 0.8 : 0)));
        cells.setColorAt(i, col);
      }
      cells.instanceColor!.needsUpdate = true;

      for (let i = 0; i < FRAMES; i++) {
        const on = smooth(i + 0.55, i + 1, run), focus = smooth(0.5, 0.6, p);
        cores.setColorAt(i, col.copy(cold).lerp(hot, on * lerp(0.75, 0.25 + 0.75 * WEIGHT[i], focus)));
        if (i < FRAMES - 1) { col.copy(cold).lerp(hot, on * 0.6); links.setColorAt(i * 2, col); links.setColorAt(i * 2 + 1, col); }
        feeds[i].material.opacity = 0.12 + 0.6 * on;
        beams[i].material.color.copy(beamCol).multiplyScalar(0.05 + on * lerp(0.2, WEIGHT[i], focus));
        for (let k = 0; k < PULSES; k++) {
          const f = (k / PULSES + t * 0.22 + i * 0.13) % 1, s = on * focus * WEIGHT[i] * Math.sin(f * Math.PI) * 1.6;
          pulses.setMatrixAt(i * PULSES + k, m.makeScale(s, s, s).setPosition(lerp(CELL_X + 0.5, OUT_X - 0.5, f), cellY(i) * (1 - f), 0));
        }
      }
      cores.instanceColor!.needsUpdate = links.instanceColor!.needsUpdate = true;
      pulses.instanceMatrix.needsUpdate = true;

      const done = smooth(0.5, 0.62, p);
      output.material.color.copy(warm).lerp(white, done);
      output.rotation.set(0, t * 0.4, 0); output.scale.setScalar(0.75 + done * 0.35);
      ring.scale.setScalar(0.7 + done * 0.4);
      const read = smooth(0.18, 0.32, p) * (1 - smooth(0.72, 0.85, p));
      for (const l of names) l.material.opacity = read;
    },
  };
};
