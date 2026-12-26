import * as THREE from "three";
import { COLOR, glow, label, light, rng, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// Three towers, one per job, oldest at the left. The job being read is lit; the page shows the newest first. Heights only show the order; they are not a measurement.
const JOBS = [["Annam.ai", "AI/ML Intern", 4.2, -5.6], ["Arcitech.ai", "Python AI Intern", 6.6, 0], ["Arcitech.ai", "Python AI Engineer", 9.4, 5.6]] as const;

export const create: StationFactory = (quality) => {
  const group = new THREE.Group(), rand = rng(5), box = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D();
  const per = quality === "high" ? 22 : 12;
  const floors = new THREE.InstancedMesh(box, solid(0x7a0c12), per * 3), lamps = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), per * 3 * 4);
  const parts = JOBS.flatMap((job, j) => Array.from({ length: per }, (_, i) => ({ j, i, w: 3 + (rand() - 0.5) * 0.7, d: 3 + (rand() - 0.5) * 0.7, lit: [rand(), rand(), rand(), rand()] })));
  const on = [glow(COLOR.hot, 1.6), glow(COLOR.amber, 1.5)], off = new THREE.Color(0x3a0508);
  parts.forEach((p, n) => p.lit.forEach((l, k) => lamps.setColorAt(n * 4 + k, l < 0.45 ? off : on[p.j === 2 && l > 0.7 ? 1 : 0])));
  floors.frustumCulled = lamps.frustumCulled = false; group.add(floors, lamps);
  const signs = JOBS.map(([name, role, h, x]) => {
    const a = label(name, 0.78), b = label(role, 0.52, "#ffc98a"), g = new THREE.Group();
    b.position.y = -0.75; g.add(a, b); g.position.set(x, h - 3.4, 0.6); group.add(g); return { a, b };
  });
  const base = new THREE.Mesh(box, solid(0x2a0509)); base.scale.set(18, 0.5, 6); base.position.y = -5.3; group.add(base);
  const strip = new THREE.Mesh(box, light(COLOR.hot, 1.7)); strip.scale.set(18, 0.08, 0.08); strip.position.set(0, -5.1, 3.05); group.add(strip);
  const tint = new THREE.Color(), lampColor = parts.map((q) => q.lit.map((l) => (l < 0.45 ? off : on[q.j === 2 && l > 0.7 ? 1 : 0]))), lit = [-1, -1, -1];
  return { group, update(p) {
    // The hold runs from 0.3 to 0.7, a third for each job.
    const a = smooth(0.418, 0.448, p), b = smooth(0.552, 0.582, p), next = [b, a * (1 - b), 1 - a];
    if (next.some((v, j) => Math.abs(v - lit[j]) > 1e-3)) {
      next.forEach((v, j) => { lit[j] = v; });
      parts.forEach((q, n) => {
        const v = lit[q.j]; floors.setColorAt(n, tint.setScalar(0.45 + 1.75 * v));
        lampColor[n].forEach((c, k) => lamps.setColorAt(n * 4 + k, tint.copy(c).multiplyScalar(0.3 + 0.95 * v)));
      });
      floors.instanceColor!.needsUpdate = lamps.instanceColor!.needsUpdate = true;
    }
    parts.forEach((f, n) => {
      const [, , h, x] = JOBS[f.j], step = h / per, k = smooth(0.02 + f.j * 0.04 + (f.i / per) * 0.1, 0.12 + f.j * 0.04 + (f.i / per) * 0.1, p);
      const y = -5 + (f.i + 0.5) * step + (1 - k) * 9;
      o.rotation.set(0, (1 - k) * 1.6, 0); o.position.set(x, y, 0); o.scale.set(f.w * k, step * 0.8 * k, f.d * k); o.updateMatrix(); floors.setMatrixAt(n, o.matrix);
      for (let c = 0; c < 4; c++) { o.position.set(x + (c - 1.5) * 0.66 * k, y, (f.d / 2 + 0.02) * k); o.scale.set(0.44 * k, step * 0.3 * k, 0.05); o.updateMatrix(); lamps.setMatrixAt(n * 4 + c, o.matrix); }
    });
    floors.instanceMatrix.needsUpdate = lamps.instanceMatrix.needsUpdate = true;
    signs.forEach((s, j) => { s.a.material.opacity = s.b.material.opacity = smooth(0.18 + j * 0.03, 0.26 + j * 0.03, p) * (0.4 + 0.6 * lit[j]); });
  } };
};
