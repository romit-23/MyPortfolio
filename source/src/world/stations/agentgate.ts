import * as THREE from "three";
import { COLOR, clamp01, glow, label, lerp, light, rng, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// 15 releases in arrival order: true = deliberately broken (5), false = unchanged agent (10).
const BROKEN = [false, true, false, false, true, false, false, true, false, false, true, false, false, true, false];
const FLOOR = -4.4, LANE = -0.7, SIZE = 1.05;
const crossing = (i: number) => 0.13 + i * 0.03; // the last release reaches the gate at p = 0.55
const SPEED = 48;
const TURN = 0.84, SHIFT = -1.6; // the lane runs from near left to far right
// Station coordinates to rig coordinates, for things laid out facing the camera.
const rigX = (x: number, z: number) => (x - SHIFT) * Math.cos(TURN) - z * Math.sin(TURN);
const rigZ = (x: number, z: number) => (x - SHIFT) * Math.sin(TURN) + z * Math.cos(TURN);

type Box = [x: number, y: number, z: number, w: number, h: number, d: number];

function boxes(list: Box[], material: THREE.Material) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, list.length);
  const m = new THREE.Matrix4();
  list.forEach(([x, y, z, w, h, d], i) => mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, z)));
  mesh.frustumCulled = false;
  return mesh;
}

function beamTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 256;
  const x = c.getContext("2d")!, rand = rng(9);
  const g = x.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, "#fff"); g.addColorStop(0.2, "#555"); g.addColorStop(0.5, "#333"); g.addColorStop(0.8, "#555"); g.addColorStop(1, "#fff");
  x.fillStyle = g; x.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 4) { x.fillStyle = `rgba(255,255,255,${rand() * 0.45})`; x.fillRect(0, y, 128, 1); }
  return new THREE.CanvasTexture(c);
}

export const create: StationFactory = (quality) => {
  const group = new THREE.Group();
  const rig = new THREE.Group();
  rig.rotation.y = TURN; rig.position.x = SHIFT;
  group.add(rig);
  const rand = rng(41);

  // Gate: two stepped pylons, a lintel, greebles, glowing channels.
  const dark: Box[] = [], mid: Box[] = [], lit: Box[] = [];
  for (const side of [-1, 1]) {
    const z = side * 3.1;
    dark.push([0, 0, z, 2, 8.8, 1.7], [0, -3.7, z, 2.9, 1.4, 2.4], [0, 3.6, z, 2.5, 0.9, 2.1]);
    mid.push([-0.95, -0.2, z - 0.62, 0.5, 6.4, 0.3], [-0.95, -0.2, z + 0.62, 0.5, 6.4, 0.3], [0.2, 0.4, z + 0.9, 1.1, 5, 0.25]);
    lit.push([-1.03, -0.2, z, 0.08, 5.8, 0.16], [-1.47, -3.6, z, 0.06, 0.12, 1.7], [-1.27, 3.6, z, 0.06, 0.12, 1.5]);
    lit.push([-0.45, 0.2, z + 0.88, 0.1, 5.4, 0.06], [0.85, -0.6, z + 0.88, 0.07, 3.6, 0.06]);
    for (let i = 0; i < 26; i++) {
      const y = lerp(-2.8, 3, rand()), h = 0.15 + rand() * 0.6;
      if (i % 2) mid.push([-1, y, z + (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.1), 0.2 + rand() * 0.25, h, 0.22]);
      else mid.push([lerp(-0.8, 0.8, rand()), y, z + 0.9, 0.15 + rand() * 0.4, h, 0.15 + rand() * 0.2]);
    }
  }
  dark.push([0, 4.75, 0, 2.3, 1.5, 8.6], [0, 5.6, 0, 1.5, 0.4, 5.6]);
  mid.push([-1.1, 4.3, 0, 0.35, 0.4, 7.4], [-1.1, 5.2, 0, 0.3, 0.25, 7.8]);
  lit.push([-1.2, 4.75, 0, 0.08, 0.14, 6.6]);
  for (let i = 0; i < 12; i++) mid.push([-1.2, 4.75, lerp(-3.8, 3.8, i / 11), 0.3, 0.55, 0.14]);
  // Lane: two rails on ties, held above the floor.
  for (const z of [-0.75, 0.75]) {
    dark.push([0, LANE - 0.85, z, 20, 0.16, 0.2]);
    lit.push([0, LANE - 0.74, z, 20, 0.04, 0.05]);
  }
  for (let x = -9; x <= 9; x += 1) mid.push([x, LANE - 0.98, 0, 0.18, 0.1, 1.9]);
  for (let x = -4; x <= 8; x += 4) if (x) dark.push([x, (LANE - 1 + FLOOR) / 2, 0, 0.4, LANE - 1 - FLOOR, 0.9]);
  rig.add(boxes(dark, solid(0x4a0a12)), boxes(mid, solid(COLOR.blood, COLOR.maroon, 0.8)), boxes(lit, light(COLOR.hot, 1.9)));

  // The scan plane fills the opening.
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 7), beamMat);
  beam.rotation.y = Math.PI / 2; beam.position.set(0, 0.5, 0);
  rig.add(beam);
  const calm = glow(COLOR.red, 0.55), hotFlash = glow(COLOR.hot, 2.2), passFlash = glow(COLOR.amber, 1.3);

  // Releases: a dark body with two glowing bands, so the colour carries the verdict.
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const body = new THREE.InstancedMesh(unit, solid(0xffffff), 15);
  const bands = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial(), 30);
  // Broken releases become sub-cubes.
  const n = quality === "high" ? 4 : 3, per = n ** 3, sub = SIZE / n;
  const bits = new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x5a0906 }), 5 * per);
  const hotBits = new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial(), 5 * per);
  for (const m of [body, bands, bits, hotBits]) { m.frustumCulled = false; rig.add(m); }

  type Bit = { ox: number; oy: number; oz: number; lx: number; ly: number; lz: number; up: number; sx: number; sy: number; delay: number; hot: boolean };
  const shards: Bit[] = [];
  for (let b = 0; b < 5; b++) for (let i = 0; i < per; i++) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 0.8;
    const hx = 0.2 - b * 1.85 + Math.cos(a) * r, hz = 4.6 + Math.sin(a) * r;
    shards.push({
      ox: ((i % n) - (n - 1) / 2) * sub, oy: ((Math.floor(i / n) % n) - (n - 1) / 2) * sub, oz: (Math.floor(i / n / n) - (n - 1) / 2) * sub,
      // One separate heap per broken release, along the front of the gate. Heaps are higher in the middle.
      lx: rigX(hx, hz), lz: rigZ(hx, hz), ly: FLOOR + sub / 2 + rand() * (1 - r) * 1.5,
      up: 0.6 + rand() * 1.6, sx: (rand() - 0.5) * 9, sy: (rand() - 0.5) * 9, delay: rand() * 0.25, hot: rand() < 0.3,
    });
  }

  const failLabel = label("5 broken: blocked", 0.8, "#ff8a66");
  failLabel.position.set(-2.6, -5.15, 8);
  const passLabel = label("10 unchanged: passed", 0.85, "#ffcf7d");
  passLabel.position.set(5.9, 2.75, -1);
  for (const l of [failLabel, passLabel]) { l.renderOrder = 5; l.material.depthTest = false; l.material.fog = false; group.add(l); }

  const o = new THREE.Object3D(), c = new THREE.Color();
  const idle = glow(COLOR.steel, 0.55), idleBand = glow(COLOR.white, 0.75), bad = glow(COLOR.hot, 2.4), good = glow(COLOR.amber, 1.7);
  const bodyBad = glow(COLOR.red), bodyGood = glow(COLOR.amber, 0.5), cool = glow(COLOR.red, 1.15), cold = glow(COLOR.blood, 1.6);

  const set = (mesh: THREE.InstancedMesh, i: number, s: number) => { o.scale.setScalar(s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); };

  const update = (progress: number, t: number) => {
    const p = Math.min(1, progress * 1.18); // every block has landed before the camera leaves
    let bad01 = 0, good01 = 0, b = 0, g = 0;
    for (let i = 0; i < 15; i++) {
      const at = crossing(i), broken = BROKEN[i], s = (p - at) * SPEED;
      let verdict: number, size = SIZE * smooth(-9.5, -7.5, s);
      o.rotation.set(0, 0, 0);
      if (broken) {
        verdict = smooth(-1.6, -0.9, s);
        const crack = clamp01((p - at) / 0.075); // starts on contact, about two releases long
        const shake = verdict * (1 - smooth(0, 0.05, crack)) * 0.05;
        o.position.set(Math.min(s, -1.25), LANE + Math.sin(p * 900) * shake, Math.cos(p * 700) * shake);
        const bx = -1.25;
        if (crack > 0) size = 0;
        bad01 = Math.max(bad01, 1 - Math.abs(clamp01((s + 2.4) / 4.8) * 2 - 1));
        for (let k = 0; k < per; k++) {
          const q = shards[b * per + k], j = b * per + k, w = clamp01((crack - q.delay) / (1 - q.delay));
          const spread = 1 + smooth(0, 0.2, crack) * 0.35, fall = w * w * (2 - w);
          o.position.set(lerp(bx + q.ox * spread, q.lx, w), lerp(LANE + q.oy * spread, q.ly, fall) + q.up * 4 * w * (1 - w), lerp(q.oz * spread, q.lz, w));
          o.rotation.set(q.sx * w, q.sy * w, 0);
          const vis = crack > 0 ? sub * 0.93 : 0;
          set(q.hot ? hotBits : bits, j, vis); set(q.hot ? bits : hotBits, j, 0);
          (q.hot ? hotBits : bits).setColorAt(j, c.copy(bad).lerp(q.hot ? cool : cold, w));
        }
        o.rotation.set(0, 0, 0);
        o.position.set(Math.min(s, bx), LANE + Math.sin(p * 900) * shake, Math.cos(p * 700) * shake);
        b++;
      } else {
        verdict = smooth(-0.3, 0.9, s);
        good01 = Math.max(good01, 1 - Math.abs(clamp01((s + 1.2) / 2.4) * 2 - 1));
        // Passed releases lift off the lane into two rows of five beside the gate.
        const k = smooth(2.5, 8, s), x = 3.1 + (4 - (g % 5)) * 1.1, y = g < 5 ? 0.35 : 1.5;
        o.position.set(lerp(Math.min(s, 8), rigX(x, -1), k), lerp(LANE, y, k) + k * Math.sin(t * 0.9 + g) * 0.05, lerp(0, rigZ(x, -1), k));
        o.rotation.y = -k * (TURN - 0.2);
        size = lerp(size, 0.7, k);
        g++;
      }
      set(body, i, size); body.setColorAt(i, c.copy(idle).lerp(broken ? bodyBad : bodyGood, verdict));
      c.copy(idleBand).lerp(broken ? bad : good, verdict);
      o.scale.set(size * 1.03, size * 0.13, size * 1.03); o.updateMatrix(); bands.setMatrixAt(i * 2, o.matrix); bands.setColorAt(i * 2, c);
      o.scale.set(size * 0.13, size * 1.03, size * 1.03); o.updateMatrix(); bands.setMatrixAt(i * 2 + 1, o.matrix); bands.setColorAt(i * 2 + 1, c);
    }
    for (const m of [body, bands, bits, hotBits]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    beamMat.color.copy(calm).lerp(passFlash, good01 * 0.6).lerp(hotFlash, bad01).multiplyScalar(1 + Math.sin(t * 3) * 0.06);
    failLabel.material.opacity = smooth(crossing(1), crossing(1) + 0.08, p);
    passLabel.material.opacity = smooth(crossing(2), crossing(2) + 0.08, p);
  };
  update(0, 0);
  return { group, update };
};
