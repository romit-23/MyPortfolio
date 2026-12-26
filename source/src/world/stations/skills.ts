import * as THREE from "three";
import { COLOR, glow, label, lerp, rng, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// One stack per group and one plate per skill listed on the page. Taller means more listed, not better.
const GROUPS = [["Agents", 8], ["Models", 4], ["Languages", 5], ["Backend", 4], ["Data stores", 5], ["Machine learning", 7]] as const;

export const create: StationFactory = () => {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D(), rand = rng(12);
  const plates = GROUPS.flatMap(([, n], g) => Array.from({ length: n }, (_, i) => ({ g, i, r: rand() - 0.5, s: rand() })));
  const slab = new THREE.InstancedMesh(box, solid(0x9c1016, 0xe0140f, 0.12), plates.length), edge = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), plates.length);
  plates.forEach((_, i) => edge.setColorAt(i, i % 3 ? glow(COLOR.hot, 1.5) : glow(COLOR.amber, 1.4)));
  slab.frustumCulled = edge.frustumCulled = false; group.add(slab, edge);
  const at = (g: number) => [((g % 3) - 1) * 5.2, g < 3 ? 0.7 : -5, g < 3 ? -2.5 : 2] as const;
  for (const [y, z] of [[0.25, -2.5], [-5.45, 2]]) { const shelf = new THREE.Mesh(box, solid(0x2a0509)); shelf.scale.set(15.5, 0.3, 4); shelf.position.set(0, y, z); group.add(shelf); }
  const tags = GROUPS.map(([name, n], g) => { const [x, y, z] = at(g), l = label(name, 0.62); l.position.set(x, y + n * 0.56 + 0.45, z); group.add(l); return l; });
  return { group, update(p, t) {
    plates.forEach((q, n) => {
      const [x, y, z] = at(q.g), k = smooth(0.06 + q.i * 0.03 + q.g * 0.02, 0.24 + q.i * 0.03 + q.g * 0.02, p), h = y + q.i * 0.56 + (1 - k) * (8 + q.s * 8) + Math.sin(t * 0.6 + q.g) * 0.05;
      const turn = lerp(q.r * 6, q.r * 0.24, k);
      o.rotation.set(0, turn, 0); o.position.set(x, h, z); o.scale.set(3.1 * k + 0.001, 0.34, 3.1 * k + 0.001); o.updateMatrix(); slab.setMatrixAt(n, o.matrix);
      o.scale.set(3.18 * k + 0.001, 0.09, 3.18 * k + 0.001); o.updateMatrix(); edge.setMatrixAt(n, o.matrix);
    });
    slab.instanceMatrix.needsUpdate = edge.instanceMatrix.needsUpdate = true;
    tags.forEach((l, g) => { l.material.opacity = smooth(0.34 + g * 0.02, 0.44 + g * 0.02, p); });
  } };
};
