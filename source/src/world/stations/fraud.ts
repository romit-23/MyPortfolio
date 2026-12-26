import * as THREE from "three";
import type { StationFactory } from "../types";
import { COLOR, glow, label, light, rng, smooth } from "../kit";

const RX = 7.4, RZ = 5.6;
/** Rolling surface. The same formula runs in the vertex shader below. */
const wave = (x: number, z: number, t: number) => Math.sin(x * 0.55 + t * 0.5) * 0.18 + Math.sin(z * 0.8 - t * 0.38 + x * 0.25) * 0.16;

export const create: StationFactory = (quality) => {
  // 10 / 7,692 and 4 / 3,077 both round to 0.13%, the share of fraud in the dataset.
  const total = quality === "low" ? 3077 : 7692, lit = quality === "low" ? 4 : 10;
  const group = new THREE.Group(), field = new THREE.Group();
  field.rotation.x = 0.55; field.position.set(0, -2.3, 0);
  group.add(field);

  // The `total` lattice points nearest the centre of a rectangle.
  const step = Math.sqrt((4 * RX * RZ) / total), spots: { x: number; z: number; d: number }[] = [];
  for (let i = -Math.ceil(RX / step) - 3; i <= RX / step + 3; i++) for (let j = -Math.ceil(RZ / step) - 3; j <= RZ / step + 3; j++) {
    const x = i * step, z = j * step;
    spots.push({ x, z, d: Math.max(Math.abs(x) / RX, Math.abs(z) / RZ) });
  }
  spots.sort((a, b) => a.d - b.d); spots.length = total;

  // Pick the lit points well apart, then take them out of the ordinary field.
  const r = rng(23), chosen = new Set<number>();
  for (let gap = quality === "low" ? 5 : 3.4; chosen.size < lit; gap *= 0.995) {
    const k = Math.floor(r() * total), s = spots[k];
    if (s.d < 0.88 && !chosen.has(k) && [...chosen].every((c) => Math.hypot(spots[c].x - s.x, spots[c].z - s.z) > gap)) chosen.add(k);
  }

  const uniforms = { uT: { value: 0 }, uDim: { value: 0 } };
  const mat = new THREE.MeshBasicMaterial({ color: glow(COLOR.hot, 1) });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uT; varying float vCrest; varying float vTop;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 o = instanceMatrix[3].xyz;
        float w = sin(o.x * .55 + uT * .5) * .18 + sin(o.z * .8 - uT * .38 + o.x * .25) * .16;
        vCrest = smoothstep(-.28, .32, w); vTop = step(0., position.y);
        transformed.y += w;`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uDim; varying float vCrest; varying float vTop;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= mix(.16, 1., vCrest) * mix(.45, 1., vTop) * mix(1., .3, uDim);");
  };
  const size = step * 0.52, points = new THREE.InstancedMesh(new THREE.BoxGeometry(size, size * 1.5, size), mat, total - lit);
  points.frustumCulled = false;
  const m = new THREE.Matrix4();
  let at = 0;
  spots.forEach((s, k) => { if (!chosen.has(k)) points.setMatrixAt(at++, m.makeTranslation(s.x, 0, s.z)); });
  field.add(points);

  // Shards stand upright in the world although the field is tilted.
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(-field.rotation.x, 0, 0));
  const width = Math.max(size, 0.1);
  const shardGeo = new THREE.CylinderGeometry(0.35, 1, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
  const shards = new THREE.InstancedMesh(shardGeo, light(COLOR.white, 1.7), lit);
  const halo = new THREE.InstancedMesh(new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow(COLOR.amber, 1.6), transparent: true, opacity: 0.8, depthWrite: false }), lit);
  shards.frustumCulled = halo.frustumCulled = false;
  field.add(shards, halo);
  const marks = [...chosen].map((k) => spots[k]).sort((a, b) => a.x - b.x);

  const title = label("0.13% of transactions are fraud", 0.72);
  title.position.set(0, 4.7, -1);
  const key = label(`${lit} of these ${total.toLocaleString("en-US")} points`, 0.5, "#ffb340");
  key.position.set(0, 3.85, -1);
  group.add(title, key);

  const pos = new THREE.Vector3(), scale = new THREE.Vector3(), flat = new THREE.Quaternion();
  return {
    group,
    update(p, t) {
      uniforms.uT.value = t;
      uniforms.uDim.value = smooth(0.2, 0.5, p);
      marks.forEach((s, i) => {
        const start = 0.2 + (i / lit) * 0.24, k = smooth(start, start + 0.16, p);
        pos.set(s.x, wave(s.x, s.z, t), s.z);
        shards.setMatrixAt(i, m.compose(pos, upright, scale.set(width * (0.8 + 0.5 * k), size + k * 3.3, width * (0.8 + 0.5 * k))));
        pos.y += size;
        const w = 0.001 + k * (0.5 + 0.04 * Math.sin(t * 1.4 + i));
        halo.setMatrixAt(i, m.compose(pos, flat, scale.set(w, 1, w)));
      });
      shards.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
      const out = 1 - smooth(0.74, 0.86, p);
      title.material.opacity = smooth(0.24, 0.36, p) * out;
      key.material.opacity = smooth(0.44, 0.56, p) * out;
    },
  };
};
