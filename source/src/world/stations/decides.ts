import * as THREE from "three";
import { COLOR, glow, label, lerp, light, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// The test itself, at its true size: 50 cases x 3 runs, averaged into 50, beside 25 security cases.
export const create: StationFactory = () => {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), o = new THREE.Object3D();
  const runs = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 150), guard = new THREE.InstancedMesh(box, solid(0xb01014, 0xe0140f, 0.5), 25);
  const c = new THREE.Color(), raw = [glow(COLOR.red, 1.1), glow(COLOR.hot, 1.15), glow(0xc81a10, 1.1)], mean = glow(0xff8f1c, 1.05);
  runs.frustumCulled = guard.frustumCulled = false; group.add(runs, guard);
  const rack = new THREE.InstancedMesh(box, solid(0x2a0509), 4); group.add(rack);
  [[-2.6, -5.2, 0, 12.6, 0.35, 5], [6.6, -5.2, 0, 4.6, 0.35, 5], [-2.6, 5, -1.9, 12.6, 0.3, 0.4], [6.6, 5, -1.9, 4.6, 0.3, 0.4]].forEach(([x, y, z, w, h, d], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); rack.setMatrixAt(i, o.matrix); });
  const a = label("50 cases, 3 runs each", 0.72), b = label("averaged to 50", 0.72, "#ffc060"), s = label("25 security cases", 0.6);
  a.position.set(-2.6, 5.9, 0); b.position.set(-2.6, 5.9, 0); s.position.set(6.6, 5.9, 0); group.add(a, b, s);
  const scan = new THREE.Mesh(box, light(COLOR.white, 1.8)); scan.scale.set(12.4, 0.06, 0.06); group.add(scan);
  return { group, update(p, t) {
    const sweep = smooth(0.1, 0.6, p);
    for (let i = 0; i < 150; i++) {
      const n = i % 50, r = (i / 50) | 0, col = n % 10, row = (n / 10) | 0, k = smooth(row / 5, row / 5 + 0.2, sweep);
      o.rotation.set(0, 0, 0); o.position.set(-8 + col * 1.2, 3.6 - row * 1.85, lerp((r - 1) * 2.1, 0, k) + Math.sin(t * 0.8 + n) * 0.04);
      o.scale.set(0.88, 1.3, lerp(0.5, r === 1 ? 0.9 : 0.3, k)); o.updateMatrix(); runs.setMatrixAt(i, o.matrix); runs.setColorAt(i, c.copy(raw[r]).lerp(mean, k));
    }
    for (let i = 0; i < 25; i++) {
      const k = smooth(0.12 + i * 0.012, 0.24 + i * 0.012, p);
      o.position.set(4.9 + (i % 5) * 0.85, 3.6 - ((i / 5) | 0) * 1.85, 0); o.rotation.set(0, (1 - k) * 3, 0); o.scale.setScalar(0.62 * k + 0.001); o.updateMatrix(); guard.setMatrixAt(i, o.matrix);
    }
    runs.instanceMatrix.needsUpdate = guard.instanceMatrix.needsUpdate = true; runs.instanceColor!.needsUpdate = true;
    scan.position.set(-2.6, lerp(4.7, -4.9, sweep), 2.7); scan.visible = sweep > 0.01 && sweep < 0.99;
    a.material.opacity = 1 - smooth(0.42, 0.5, p); b.material.opacity = smooth(0.5, 0.58, p);
  } };
};
