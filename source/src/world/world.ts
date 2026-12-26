import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { createCity } from "./city";
import { clamp01, lerp, rng, smooth } from "./kit";
import type { Quality, Station, StationFactory } from "./types";

const GAP = 105;
const HOLD = new THREE.Vector3(0, 1.5, 26);

export interface StopInput { create: StationFactory; side: number; wide: boolean } // side of the picture the subject moves to

export function createWorld(canvas: HTMLCanvasElement, stops: StopInput[], quality: Quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 420);
  const fogA = new THREE.Color(0x1c0312), fogB = new THREE.Color(0xa30a0c), fog = new THREE.FogExp2(0x1c0312, 0.0078);
  scene.fog = fog; scene.background = fog.color;
  scene.add(new THREE.HemisphereLight(0xffb9a0, 0x30030f, 1.5));
  const key = new THREE.DirectionalLight(0xffd9c2, 2.4); key.position.set(-6, 10, 12); scene.add(key);

  const centres = stops.map((_, i) => new THREE.Vector3(i === 0 ? 0 : i % 2 ? 9 : -9, i === 0 ? 1 : 3 + (i % 3) * 3, -i * GAP));
  const length = (stops.length - 1) * GAP;
  const eyes: THREE.Vector3[] = [], looks: THREE.Vector3[] = [];
  centres.forEach((c, i) => {
    eyes.push(c.clone().add(HOLD)); looks.push(c.clone());
    const n = centres[i + 1];
    if (n) {
      // Pass beside the subject, low then high, so the flight never cuts through it.
      const s = i % 2 ? 1 : -1;
      eyes.push(new THREE.Vector3(c.x + s * 15, c.y + (i % 2 ? 7 : -4), c.z - 8));
      looks.push(new THREE.Vector3(lerp(c.x, n.x, 0.6), n.y - 2, c.z - GAP * 0.55));
    }
  });
  const eyeCurve = new THREE.CatmullRomCurve3(eyes, false, "centripetal"), lookCurve = new THREE.CatmullRomCurve3(looks, false, "centripetal");
  const probe = Array.from({ length: 480 }, (_, i) => eyeCurve.getPoint(i / 479));
  const clear = (x: number, z: number, r: number) =>
    probe.every((q) => Math.hypot(q.x - x, q.z - z) > r + 4) &&
    // Keep each subject's stage open, from the camera to well behind it.
    centres.every((c) => !(z < c.z + 30 && z > c.z - 22 && Math.abs(x - c.x) < 19 + r) &&
      // Phones stand further back, so that lane stays open too.
      !(z >= c.z + 30 && z < c.z + 64 && Math.abs(x - c.x) < 9 + r));
  const city = createCity(quality, length, clear); scene.add(city.group);

  const dustN = quality === "high" ? 2600 : 900, dustPos = new Float32Array(dustN * 3), r = rng(91);
  for (let i = 0; i < dustN; i++) dustPos.set([(r() - 0.5) * 90, -10 + r() * 50, 34 - r() * (length + 90)], i * 3);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dustPos, 3)),
    new THREE.PointsMaterial({ color: new THREE.Color(2.2, 0.7, 0.3), size: 0.13, transparent: true, opacity: 0.8, depthWrite: false }));
  scene.add(dust);

  const stations: Station[] = stops.map((s, i) => { const st = s.create(quality); st.group.position.copy(centres[i]); scene.add(st.group); return st; });

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.42, 1); composer.addPass(bloom);
  // Glow is soft by nature, so it runs at half size and leaves the budget for a sharp picture.
  const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (x, y) => bloomSize(Math.ceil(x / 2), Math.ceil(y / 2));
  composer.addPass(new OutputPass());

  let w = 1, h = 1, ratio = 1;
  function resize(width: number, height: number, pixels: number) {
    w = width; h = height; ratio = pixels;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h;
  }

  const eye = new THREE.Vector3(), look = new THREE.Vector3(), toward = new THREE.Vector3();
  const centred = (i: number) => (stops[i].side === 0 ? 1 : 0);
  /**
   * f: position on the flight. Whole numbers are holds, fractions the flight between them.
   * hold: progress through the current hold, 0 to 1.
   */
  function render(f: number, hold: number, t: number) {
    const last = stops.length - 1, i = Math.min(last, Math.floor(f + 1e-6)), k = clamp01(f - i), e = k * k * (3 - 2 * k);
    const u = clamp01((i + e) / last);
    eyeCurve.getPoint(u, eye); lookCurve.getPoint(u, look);
    const held = 1 - smooth(0, 0.25, Math.min(k, 1 - k));
    const drift = (k > 0.5 ? 0 : hold) - 0.5;
    eye.x += held * (drift * 3 + Math.sin(t * 0.25) * 0.35); eye.y += held * Math.sin(t * 0.31) * 0.25;
    const portrait = w / h < 0.85;
    // A narrow picture needs more distance to keep the subject whole.
    const near = lerp(centred(i), centred(Math.min(last, i + 1)), e), far = lerp(+stops[i].wide, +stops[Math.min(last, i + 1)].wide, e);
    eye.addScaledVector(toward.copy(look).sub(eye).normalize(), -held * (portrait ? lerp(29, 17, near) : 2.5 + 4 * near + 5 * far));
    camera.position.copy(eye); camera.lookAt(look);
    camera.fov = 42 + 20 * Math.sin(Math.PI * k) ** 2;
    const side = lerp(stops[i].side, stops[Math.min(last, i + 1)].side, e);
    if (portrait) camera.setViewOffset(w, h, 0, h * lerp(0.24, 0.15, near), w, h);
    else camera.setViewOffset(w, h, -side * w * lerp(0.185, 0.25, far), h * 0.145 * near, w, h);
    camera.updateProjectionMatrix();

    fog.color.lerpColors(fogA, fogB, smooth(0.2, 1.1, f) * (1 - smooth(last - 0.8, last, f)) * (0.75 + 0.25 * Math.sin(Math.PI * k)));
    city.uniforms.fogColor.value.copy(fog.color); city.uniforms.fogDensity.value = fog.density; city.uniforms.t.value = t;
    stations.forEach((s, j) => {
      const d = f - j;
      s.group.visible = d > -1 && d < 1;
      if (!s.group.visible) return;
      const at = i === j && k < 1e-4 ? 0.3 + hold * 0.4 : d < 0 ? 0.3 * (1 + d) : 0.7 + 0.3 * d;
      s.update(at, t);
    });
    composer.render();
  }
  return { render, resize, renderer };
}
