import * as THREE from "three";
import { COLOR, glow, label, lerp, light, rng, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// Blind set 2, 120 lines. Ten rows; each group is a whole number of columns, so the counts can be read off.
type Result = "caught" | "missed" | "passed" | "alarm";
const GROUPS: { cols: number; result: (i: number) => Result; text: string[]; hex: string }[] = [
  { cols: 2, result: () => "caught", text: ["20 of 20", "invented", "facts caught"], hex: "#ff9a78" },
  { cols: 4, result: (i) => (i < 18 ? "caught" : "missed"), text: ["18 of 40", "inflated", "claims caught"], hex: "#ff9a78" },
  { cols: 6, result: (i) => (i < 4 ? "alarm" : "passed"), text: ["4 false alarms", "in 60 true lines"], hex: "#ffcf7d" },
];
const ROWS = 10, PITCH_X = 1.12, PITCH_Y = 0.66, GAP = 1, RADIUS = 17, TOP = 2.35;
const WIDTH = 12 * PITCH_X + 2 * GAP;

/** Point on the curved wall. x runs along the wall; out moves toward the viewer. */
const place = (o: THREE.Object3D, x: number, y: number, out: number) => {
  const a = x / RADIUS, r = RADIUS - out;
  o.position.set(Math.sin(a) * r, y, RADIUS - Math.cos(a) * r - 1.5);
  o.rotation.set(0, -a, 0);
};

function haloTexture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 4;
  const x = c.getContext("2d")!, g = x.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, "#000"); g.addColorStop(0.35, "#1c1c1c"); g.addColorStop(0.5, "#fff"); g.addColorStop(0.65, "#1c1c1c"); g.addColorStop(1, "#000");
  x.fillStyle = g; x.fillRect(0, 0, 128, 4);
  return new THREE.CanvasTexture(c);
}

export const create: StationFactory = (quality) => {
  const group = new THREE.Group(), rand = rng(120), o = new THREE.Object3D(), c = new THREE.Color();
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const add = <T extends THREE.Object3D>(m: T) => { m.frustumCulled = false; group.add(m); return m; };

  type Slab = { x: number; y: number; result: Result; bars: [number, number]; jitter: number };
  const slabs: Slab[] = [];
  let left = -WIDTH / 2;
  const labels: { mesh: ReturnType<typeof label>; at: number }[] = [];
  for (const g of GROUPS) {
    const width = g.cols * PITCH_X;
    for (let i = 0; i < g.cols * ROWS; i++) slabs.push({
      x: left + ((i % g.cols) + 0.5) * PITCH_X, y: TOP - Math.floor(i / g.cols) * PITCH_Y,
      result: g.result(i), bars: [0.45 + rand() * 0.4, 0.25 + rand() * 0.45], jitter: rand(),
    });
    g.text.forEach((line, i) => {
      const h = i ? 0.55 : 0.92, mesh = label(line, h, i ? "#fff3ea" : g.hex), w = mesh.geometry.parameters.width;
      place(mesh, left + w / 2, TOP + 0.75 + (g.text.length - 1 - i) * 0.6 + (i ? 0 : 0.14), 1.2);
      mesh.material.depthTest = false; mesh.material.fog = false; mesh.renderOrder = 5; group.add(mesh);
      labels.push({ mesh, at: left + width });
    });
    left += width + GAP;
  }

  // Frame: ribs behind the slabs, two curved rails and small blocks standing off the back.
  const bottom = TOP - (ROWS - 1) * PITCH_Y, midY = (TOP + bottom) / 2, height = TOP - bottom + 1;
  const ribs = 34, back = quality === "high" ? 150 : 50;
  const frame = add(new THREE.InstancedMesh(unit, solid(0x4a0a12), ribs + 2 * ribs + back));
  let k = 0;
  const put = (x: number, y: number, out: number, w: number, h: number, d: number) => { place(o, x, y, out); o.scale.set(w, h, d); o.updateMatrix(); frame.setMatrixAt(k++, o.matrix); };
  const step = (WIDTH + 1) / (ribs - 1);
  for (let i = 0; i < ribs; i++) {
    const x = -WIDTH / 2 - 0.5 + i * step;
    put(x, midY, -0.55, 0.12, height + 0.5, 0.35);
    put(x, TOP + 0.52, 0.1, step * 1.04, 0.16, 0.7);
    put(x, bottom - 0.6, 0.1, step * 1.04, 0.3, 1.1);
  }
  for (let i = 0; i < back; i++) put((rand() - 0.5) * (WIDTH + 1), lerp(bottom - 0.4, TOP + 0.3, rand()), -1 - rand() * 1.6, 0.2 + rand() * 1.1, 0.15 + rand() * 1.3, 0.3 + rand());
  const strip = add(new THREE.InstancedMesh(unit, light(COLOR.hot, 1.5), ribs));
  for (let i = 0; i < ribs; i++) { place(o, -WIDTH / 2 - 0.5 + i * step, bottom - 0.55, 0.68); o.scale.set(step * 1.04, 0.05, 0.05); o.updateMatrix(); strip.setMatrixAt(i, o.matrix); }

  // Each slab is a block with two "text" bars on its face.
  const body = add(new THREE.InstancedMesh(unit, new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.15, emissive: 0x1c0306 }), 120));
  const bars = add(new THREE.InstancedMesh(unit, new THREE.MeshBasicMaterial(), 240));

  // Scanner: a hot rod between two carriages, with a halo.
  const scanner = new THREE.Group(); group.add(scanner);
  const rod = new THREE.Mesh(unit, light(COLOR.white, 2)); rod.scale.set(0.07, height + 0.9, 0.07);
  const haloMat = new THREE.MeshBasicMaterial({ map: haloTexture(), color: glow(COLOR.hot, 1.1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, height + 0.5), haloMat); halo.position.z = -0.1;
  scanner.add(rod, halo);
  for (const s of [-1, 1]) { const car = new THREE.Mesh(unit, solid(COLOR.steel)); car.scale.set(0.7, 0.42, 0.7); car.position.y = s * (height + 0.9) / 2; scanner.add(car); }

  const LOOK: Record<Result, { body: THREE.Color; bar: THREE.Color; out: number }> = {
    caught: { body: glow(COLOR.red, 1.15), bar: glow(COLOR.white, 1.02), out: 1.35 },
    missed: { body: glow(COLOR.steel, 0.5), bar: glow(COLOR.ink), out: 0 },
    passed: { body: glow(COLOR.amber, 0.42), bar: glow(COLOR.amber, 1.35), out: 0 },
    alarm: { body: glow(COLOR.white, 1), bar: glow(COLOR.red), out: 1.35 },
  };
  const waiting = glow(COLOR.blood, 0.7), waitingBar = glow(COLOR.red, 0.8), flash = glow(COLOR.white, 1.8);

  const update = (p: number, t: number) => {
    const sweep = lerp(-WIDTH / 2 - 0.8, WIDTH / 2 + 0.8, Math.min(1, Math.max(0, (p - 0.15) / 0.45)));
    for (let i = 0; i < 120; i++) {
      const s = slabs[i], look = LOOK[s.result], since = sweep - s.x;
      const done = smooth(0, 0.7, since), out = smooth(0.05, 1.5 + s.jitter * 0.4, since) * look.out;
      const hit = Math.max(0, 1 - Math.abs(since) / 0.55);
      const drift = out ? Math.sin(t * 0.8 + s.jitter * 6.3) * 0.05 * done : 0;
      place(o, s.x, s.y, out + drift); o.scale.set(0.98, 0.48, 0.3); o.updateMatrix();
      body.setMatrixAt(i, o.matrix); body.setColorAt(i, c.copy(waiting).lerp(look.body, done));
      for (let b = 0; b < 2; b++) {
        const w = s.bars[b];
        place(o, s.x - 0.42 + w / 2, s.y + (b ? -0.1 : 0.09), out + drift + 0.16);
        o.scale.set(w, 0.075, 0.03); o.updateMatrix();
        bars.setMatrixAt(i * 2 + b, o.matrix); bars.setColorAt(i * 2 + b, c.copy(waitingBar).lerp(look.bar, done).lerp(flash, hit * 0.8));
      }
    }
    for (const m of [body, bars]) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    place(scanner, sweep, midY, 0.75);
    const on = smooth(0.1, 0.16, p) * (1 - smooth(0.6, 0.66, p));
    scanner.visible = on > 0.01; scanner.scale.y = on;
    haloMat.opacity = on * (0.85 + Math.sin(t * 5) * 0.08);
    for (const l of labels) l.mesh.material.opacity = smooth(-0.2, 0.8, sweep - l.at);
  };
  update(0, 0);
  return { group, update };
};
