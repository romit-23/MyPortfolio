import * as THREE from "three";
import { COLOR, glow, lerp, rng, smooth } from "../kit";
import type { StationFactory } from "../types";

// The letter R on a 7 x 9 grid. Blocks gather into it, then burst outward as the camera leaves.
// Blocks near the cursor jump toward the visitor, glow and spring back.
const TURN = -0.32; // the letter stands at an angle, so its sides catch the light
const REACH = 3.4, STIFF = 95, DAMP = 10;
const R = ["######.", "#######", "##...##", "##...##", "######.", "#####..", "##.###.", "##..###", "##...##"];

export const create: StationFactory = (quality) => {
  const group = new THREE.Group(), rand = rng(23);
  const cells: [number, number][] = [];
  R.forEach((row, y) => [...row].forEach((c, x) => c === "#" && cells.push([x - 3, 4 - y])));
  const per = quality === "high" ? 9 : 4, n = cells.length * per;
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0.1 }), n);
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
  mesh.rotation.y = TURN; group.add(mesh);

  const halo = new THREE.Mesh(new THREE.PlaneGeometry(38, 38), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { a: { value: 1 } },
    vertexShader: "varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: "varying vec2 v; uniform float a; void main(){ float d=length(v)*2.; float g=pow(max(0.,1.-d),2.2); gl_FragColor=vec4(vec3(.9,.03,.02)*g*a*.4,1.); }",
  }));
  halo.position.z = -5; group.add(halo);

  const o = new THREE.Object3D(), push = new Float32Array(n * 3), speed = new Float32Array(n * 3), tint = new THREE.Color();
  const base = Array.from({ length: n }, (_, i) => { const c = new THREE.Color(); mesh.getColorAt(i, c); return c; });
  let last = 0, moving = false;
  return {
    group,
    update(p, t, cursor) {
      const out = smooth(0.68, 1, p), dt = Math.min(1 / 30, Math.max(0, t - last)), ease = 1 - Math.exp(-dt * 5); last = t;
      const live = cursor && out < 0.5 ? cursor : null;
      // The whole letter turns a little to face the cursor.
      mesh.rotation.y += ((live ? Math.max(-1, Math.min(1, live.x / 14)) * 0.32 : 0) + TURN - mesh.rotation.y) * ease;
      mesh.rotation.x += ((live ? Math.max(-1, Math.min(1, -live.y / 9)) * 0.18 : 0) - mesh.rotation.x) * ease;
      if (live || moving) {
        let energy = 0;
        for (let i = 0; i < n; i++) {
          let tx = 0, ty = 0, tz = 0;
          if (live) {
            const dx = home[i].x - live.x, dy = home[i].y - live.y, d = Math.hypot(dx, dy);
            if (d < REACH) { const k = (1 - d / REACH) ** 1.5, u = 1.5 * k / Math.max(d, 0.3), z = i % per ? 4.6 : 2.8; tx = dx * u; ty = dy * u; tz = z * k; }
          }
          for (let a = 0; a < 3; a++) {
            const j = i * 3 + a, goal = a === 0 ? tx : a === 1 ? ty : tz;
            speed[j] += ((goal - push[j]) * STIFF - speed[j] * DAMP) * dt; push[j] += speed[j] * dt;
            energy += Math.abs(push[j]) + Math.abs(speed[j]);
          }
          mesh.setColorAt(i, tint.copy(base[i]).multiplyScalar(1 + Math.max(0, push[i * 3 + 2]) * 0.32));
        }
        mesh.instanceColor!.needsUpdate = true;
        moving = energy > 0.01; if (!moving) { push.fill(0); speed.fill(0); }
      }
      for (let i = 0; i < n; i++) {
        const h = home[i], w = away[i], s = spin[i], f = Math.sin(t * 0.7 + phase[i]) * 0.09;
        o.position.set(lerp(h.x, w.x, out) + push[i * 3], lerp(h.y, w.y, out) + f + push[i * 3 + 1], lerp(h.z, w.z, out) + f * 2 + push[i * 3 + 2]);
        const roll = push[i * 3 + 2] * 0.09; o.rotation.set(s.x * (out + roll), s.y * (out + roll), s.z * out);
        o.scale.setScalar(size[i]);
        o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      (halo.material as THREE.ShaderMaterial).uniforms.a.value = 1 - out;
    },
  };
};
