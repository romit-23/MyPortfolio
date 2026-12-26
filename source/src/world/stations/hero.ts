import * as THREE from "three";
import { COLOR, glow, lerp, rng, smooth } from "../kit";
import type { StationFactory } from "../types";

// The letter R on a 7 x 9 grid. Blocks gather into it, then burst outward as the camera leaves.
const R = ["######.", "#######", "##...##", "##...##", "######.", "#####..", "##.###.", "##..###", "##...##"];

export const create: StationFactory = (quality) => {
  const group = new THREE.Group(), rand = rng(23);
  const cells: [number, number][] = [];
  R.forEach((row, y) => [...row].forEach((c, x) => c === "#" && cells.push([x - 3, 4 - y])));
  const per = quality === "high" ? 9 : 4, n = cells.length * per;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), n);
  mesh.frustumCulled = false;
  const home: THREE.Vector3[] = [], away: THREE.Vector3[] = [], spin: THREE.Vector3[] = [], size: number[] = [], phase: number[] = [];
  const tones = [glow(COLOR.red, 1.15), glow(COLOR.hot, 1.25), glow(COLOR.blood, 1.3), glow(0xff7a18, 1.35)];
  for (let i = 0; i < n; i++) {
    const [cx, cy] = cells[Math.floor(i / per)];
    const big = i % per === 0;
    home.push(new THREE.Vector3((cx + (big ? 0 : (rand() - 0.5) * 0.8)) * 1.12, (cy + (big ? 0 : (rand() - 0.5) * 0.8)) * 1.12 + 0.6, (rand() - 0.5) * (big ? 1.4 : 3.4)));
    const a = rand() * Math.PI * 2, r = 9 + rand() * 26;
    away.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.7 + 4, 8 - rand() * 50));
    spin.push(new THREE.Vector3(rand() * 5, rand() * 5, rand() * 5));
    size.push(big ? 0.98 : 0.14 + rand() * 0.3);
    phase.push(rand() * 6.28);
    const k = rand();
    mesh.setColorAt(i, tones[big ? (k < 0.7 ? 0 : 2) : k < 0.5 ? 1 : k < 0.86 ? 0 : 3]);
  }
  group.add(mesh);

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 1 } },
    vertexShader: "varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec2 v; uniform float a; void main(){ float d=length(v)*2.; float g=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(vec3(.9,.03,.02)*g*a,1.); }",
  }));
  halo.position.z = -5; group.add(halo);

  const o = new THREE.Object3D();
  return {
    group,
    update(p, t) {
      const out = smooth(0.68, 1, p);
      for (let i = 0; i < n; i++) {
        const h = home[i], w = away[i], s = spin[i], f = Math.sin(t * 0.7 + phase[i]) * 0.09;
        o.position.set(lerp(h.x, w.x, out), lerp(h.y, w.y, out) + f, lerp(h.z, w.z, out) + f * 2);
        o.rotation.set(s.x * out, s.y * out, s.z * out);
        o.scale.setScalar(size[i]);
        o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      (halo.material as THREE.ShaderMaterial).uniforms.a.value = 1 - out;
    },
  };
};
