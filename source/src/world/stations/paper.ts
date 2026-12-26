import * as THREE from "three";
import { COLOR, glow, label, light, rng, smooth, solid } from "../kit";
import type { StationFactory } from "../types";

// One published page, and the five authors in front of it. The second is lit.
export const create: StationFactory = () => {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(1, 1, 1), rand = rng(44), o = new THREE.Object3D();
  const page = new THREE.Group(); page.position.set(0, 1.2, -2.5); group.add(page);
  const sheet = new THREE.Mesh(box, solid(0xf6e9e0, 0xf6e9e0, 0.22)); sheet.scale.set(8.4, 10.6, 0.16); page.add(sheet);
  const lines = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial(), 56), dark = new THREE.Color(0x3a1218), red = new THREE.Color(COLOR.red);
  let n = 0; const put = (x: number, y: number, w: number, h: number, c: THREE.Color) => { o.position.set(x, y, 0.1); o.scale.set(w, h, 0.03); o.updateMatrix(); lines.setMatrixAt(n, o.matrix); lines.setColorAt(n++, c); };
  put(0, 4.4, 6.4, 0.34, red); put(0, 3.85, 4.6, 0.34, red); put(0, 3.2, 5, 0.12, dark);
  for (const x of [-1.95, 1.95]) for (let i = 0; i < 24; i++) put(x - (i % 7 === 6 ? 0.6 : 0), 2.5 - i * 0.29, i % 7 === 6 ? 2 : 3.2 - rand() * 0.15, 0.1, dark);
  lines.count = n; page.add(lines);
  const posts = Array.from({ length: 5 }, (_, i) => {
    const me = i === 1, m = new THREE.Mesh(box, me ? new THREE.MeshBasicMaterial({ color: glow(0xff9a20, 1.25) }) : solid(0x8c1016, 0xe0140f, 0.18));
    m.position.x = (i - 2) * 2.7; m.position.z = 3; group.add(m); return m;
  });
  const floor = new THREE.Mesh(box, solid(0x2a0509)); floor.scale.set(15.5, 0.4, 5); floor.position.set(0, -5.3, 2); group.add(floor);
  const edge = new THREE.Mesh(box, light(COLOR.hot, 1.7)); edge.scale.set(15.5, 0.07, 0.07); edge.position.set(0, -5.1, 4.52); group.add(edge);
  const tag = label("Second of five authors", 0.68, "#ffc060"); tag.position.set(-2.7, -6.15, 4.6); group.add(tag);
  return { group, update(p, t) {
    page.rotation.y = 0.5 - smooth(0, 0.5, p) * 0.75 + Math.sin(t * 0.3) * 0.02; page.position.y = 1.2 + Math.sin(t * 0.5) * 0.1;
    posts.forEach((m, i) => { const k = smooth(0.12 + i * 0.05, 0.3 + i * 0.05, p), h = (i === 1 ? 3.6 : 2.7) * k + 0.01; m.scale.set(1.3, h, 1.3); m.position.y = -5.1 + h / 2; });
    tag.material.opacity = smooth(0.32, 0.42, p);
  } };
};
