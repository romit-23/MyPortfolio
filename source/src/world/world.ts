import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import type { Tone } from "../palette";
import { createCity } from "./city";
import { clamp01, lerp, rng, smooth } from "./kit";
import type { Quality, Station, StationFactory } from "./types";

const GAP = 105;
const HOLD = new THREE.Vector3(0, 1.5, 26);
/**
 * The route, set by hand so it never settles into left, right, left. One row per stop:
 * where the subject stands (x, y), then how the camera leaves it (sideways, up). A small sideways value with a large up value flies over the top.
 */
const ROUTE = [
  [0, 1, -15, -2], [8, 6, 16, 6], [14, 3, 3, 18], [-6, 10, 15, -4], [-13, 4, -16, 8], [-5, 11, -15, 1],
  [9, 3, -4, 18], [4, 8, 15, 5], [-9, 5, -15, -3], [2, 11, 4, 17], [-4, 5, 0, 0],
] as const;

export interface StopInput { create: StationFactory; side: number; wide: boolean; tone: Tone; between: boolean } // side: of the picture the subject moves to. between: text is read during the flight after this stop

export function createWorld(canvas: HTMLCanvasElement, stops: StopInput[], quality: Quality) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.1, 420);
  const fogA = new THREE.Color(0x1c0312), fogB = new THREE.Color(0xa30a0c), fog = new THREE.FogExp2(0x1c0312, 0.0078);
  scene.fog = fog; scene.background = fog.color;
  scene.add(new THREE.HemisphereLight(0xffb9a0, 0x30030f, 1.5));
  const key = new THREE.DirectionalLight(0xffd9c2, 2.4); key.position.set(-6, 10, 12); scene.add(key);

  const centres = stops.map((_, i) => new THREE.Vector3(ROUTE[i][0], ROUTE[i][1], -i * GAP));
  const length = (stops.length - 1) * GAP;
  const eyes: THREE.Vector3[] = [], looks: THREE.Vector3[] = [];
  centres.forEach((c, i) => {
    eyes.push(c.clone().add(HOLD)); looks.push(c.clone());
    const n = centres[i + 1];
    if (n) {
      // Pass beside or over the subject, so the flight never cuts through it.
      eyes.push(new THREE.Vector3(c.x + ROUTE[i][2], c.y + ROUTE[i][3], c.z - 8));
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
  const city = createCity(quality, length, clear); scene.add(city.group); const railColor = city.rail.color.clone();

  const dustN = quality === "high" ? 2600 : 900, dustPos = new Float32Array(dustN * 3), r = rng(91);
  for (let i = 0; i < dustN; i++) dustPos.set([(r() - 0.5) * 90, -10 + r() * 50, 34 - r() * (length + 90)], i * 3);
  const dust = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(dustPos, 3)),
    new THREE.PointsMaterial({ color: new THREE.Color(2.2, 0.7, 0.3), size: 0.13, transparent: true, opacity: 0.8, depthWrite: false }));
  scene.add(dust);

  const stations: Station[] = stops.map((s, i) => { const st = s.create(quality); st.group.position.copy(centres[i]); scene.add(st.group); return st; });

  // One soft light behind the subject. The first and last stop get full rays, because there the R is the whole picture.
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(110, 80), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, power: { value: 0 }, beams: { value: 0 } },
    vertexShader: "varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
    fragmentShader: /* glsl */ `varying vec2 v; uniform float t, power, beams;
      void main(){ float d=length(v), a=atan(v.y,v.x);
        float n=.5+.5*sin(a*7.+t*.05+sin(a*3.-t*.07)*2.); n*=.55+.45*sin(a*19.-t*.09); n=mix(n,.5+.5*sin(a*31.+t*.06),.14);
        float edge=smoothstep(40.,12.,d), beam=pow(max(n,0.),1.7)*edge*exp(-d*.045)*smoothstep(1.,13.,d)*beams, pool=exp(-d*d*.011);
        float grain=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)/255.;
        gl_FragColor=vec4((vec3(.62,.02,.02)*(beam*1.3+pool*mix(.55,.95,beams))+vec3(.34)*(beam*exp(-d*.07)+pool*.22*beams)+grain)*power*smoothstep(-14.5,-5.,v.y),1.); }`,
  }));
  rays.renderOrder = 3; scene.add(rays);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.42, 1); composer.addPass(bloom);
  // Glow is soft by nature, so it runs at half size and leaves the budget for a sharp picture.
  const bloomSize = bloom.setSize.bind(bloom); bloom.setSize = (x, y) => bloomSize(Math.ceil(x / 2), Math.ceil(y / 2));
  // The scenes are built from red, amber and white. This pass splits each pixel back into those three and swaps in the stop's own colours.
  // Reds that lean to amber (windows, sparks) turn fully to the accent, so lights stay warm in a blue city.
  // Bright colours wash out on their way to the screen, so the scene gets a deeper version of the text accent.
  const rich = (hex: string) => { const c = new THREE.Color(hex); return c.setRGB(c.r * 1.05, c.g ** 1.45, c.b ** 1.6); };
  const tones = stops.map(({ tone }) => ({ main: new THREE.Color(tone.main), accent: rich(tone.accent), light: new THREE.Color(tone.light) }));
  // It runs inside the final output step, so it costs no extra pass.
  const output = new OutputPass(), grade = { main: { value: new THREE.Color() }, accent: { value: new THREE.Color() }, light: { value: new THREE.Color() } };
  const read = "gl_FragColor = texture2D( tDiffuse, vUv );", shader = output.material.fragmentShader;
  if (!shader.includes(read)) throw new Error("three.js changed its output shader: update the colour step in world.ts");
  Object.assign(output.uniforms, { toneMain: grade.main, toneAccent: grade.accent, toneLight: grade.light });
  output.material.fragmentShader = shader.replace("uniform sampler2D tDiffuse;", "uniform sampler2D tDiffuse; uniform vec3 toneMain, toneAccent, toneLight;").replace(read, `${read}
    { vec3 c = gl_FragColor.rgb; float w = c.b, a = max(0., c.g - c.b) / .45, r = max(0., c.r - w - a), s = smoothstep(.04, .3, a / (r + a + 1e-4));
      gl_FragColor.rgb = r * (1. - s) * toneMain * 1.35 + (a + r * s * .75) * toneAccent + w * toneLight; }`);
  composer.addPass(output);

  let w = 1, h = 1, ratio = 1;
  function resize(width: number, height: number, pixels: number) {
    w = width; h = height; ratio = pixels;
    renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio); composer.setSize(w, h);
    camera.aspect = w / h;
  }

  // The mouse, as a point on the upright plane through the subject.
  const mouse = new THREE.Vector2(); let hasMouse = false;
  const ray = new THREE.Raycaster(), wall = new THREE.Plane(new THREE.Vector3(0, 0, 1)), hit = new THREE.Vector3(), cursor = { x: 0, y: 0 };
  function point(x: number | null, y = 0) { hasMouse = x !== null; if (x !== null) mouse.set((x / w) * 2 - 1, 1 - (y / h) * 2); }
  const cursorOn = (g: THREE.Object3D) => {
    if (!hasMouse) return null;
    wall.constant = -g.position.z; ray.setFromCamera(mouse, camera);
    if (!ray.ray.intersectPlane(wall, hit)) return null;
    cursor.x = hit.x - g.position.x; cursor.y = hit.y - g.position.y; return cursor;
  };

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
    else camera.setViewOffset(w, h, -side * w * lerp(0.215, 0.25, far), h * 0.145 * near, w, h);
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    const from = tones[i], to = tones[Math.min(last, i + 1)];
    for (const key of ["main", "accent", "light"] as const) grade[key].value.lerpColors(from[key], to[key], e);
    // Words read in flight need a quiet picture too.
    const calm = Math.max(held, stops[i].between ? 0.8 : 0), at = k > 0.5 ? Math.min(last, i + 1) : i, open = at === 0 || at === last;
    rays.position.copy(centres[at]); rays.position.z -= 13; rays.position.y += 1;
    rays.material.uniforms.t.value = t; rays.material.uniforms.power.value = held; rays.material.uniforms.beams.value = open ? 1 : 0;
    fog.color.lerpColors(fogA, fogB, smooth(0.2, 1.1, f) * (1 - smooth(last - 0.8, last, f)) * (0.75 + 0.25 * Math.sin(Math.PI * k)) * (1 - 0.72 * calm));
    city.uniforms.fogColor.value.copy(fog.color); city.uniforms.fogDensity.value = fog.density; city.uniforms.t.value = t; city.uniforms.calm.value = calm;
    city.rail.color.copy(railColor).multiplyScalar(1 - 0.8 * calm);
    stations.forEach((s, j) => {
      const d = f - j;
      s.group.visible = d > -1 && d < 1;
      if (!s.group.visible) return;
      const at = i === j && k < 1e-4 ? 0.3 + hold * 0.4 : d < 0 ? 0.3 * (1 + d) : 0.7 + 0.3 * d;
      s.update(at, t, j === 0 || j === last ? cursorOn(s.group) : null);
    });
    composer.render();
  }
  return { render, resize, point, renderer };
}
