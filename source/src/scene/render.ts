import {
  BufferAttribute, BufferGeometry, CustomBlending, DynamicDrawUsage, ExtrudeGeometry, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry,
  Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PerspectiveCamera, Quaternion, Scene, ShaderMaterial, Shape, Vector3, Vector4, WebGLRenderer,
} from "three";
import { COUNT, archFrag, archVert, ballFrag, ballVert, floorFrag, floorVert } from "./shaders";

export type Ball = { p: Vector3; red: number; q: Quaternion };
/** `lamp` is the brightness of the pool of light on a dark floor, `wide` its size in ball radii. */
export type Light = { ink: number; dusk: number; lamp: number; wide: number; pool: Vector3 };
export type Arch = { x: number; z: number; angle: number };
const ARCH = { half: 1.4, leg: 1.8, tube: 0.1, depth: 0.7 };
const FOV = 15, PITCH = 0.56;

function archGeometry() {
  const { half, leg, tube, depth } = ARCH, line = new Shape();
  line.moveTo(-half - tube, 0).lineTo(-half - tube, leg).absarc(0, leg, half + tube, Math.PI, 0, true).lineTo(half + tube, 0)
    .lineTo(half, 0).lineTo(half, leg).absarc(0, leg, half, 0, Math.PI, false).lineTo(-half, 0);
  const g = new ExtrudeGeometry(line, { depth, curveSegments: 64, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3 });
  return g.translate(0, 0, -depth / 2).rotateY(Math.PI / 2);
}

export function createView(canvas: HTMLCanvasElement) {
  const gl = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  gl.setClearColor(0, 0);
  const scene = new Scene(), camera = new PerspectiveCamera(FOV, 1, 1, 400);
  const spheres = Array.from({ length: COUNT }, () => new Vector4());
  const uniforms = {
    uS: { value: spheres }, uN: { value: 0 }, uInk: { value: 0 }, uDusk: { value: 0 }, uPool: { value: new Vector4(0, 0, 1, 0) }, uCam: { value: camera.position }, uInv: { value: new Matrix4() }, uVP: { value: new Matrix4() },
    uPx: { value: 0.01 }, uArch: { value: new Vector4() }, uArchSize: { value: new Vector4(ARCH.half, ARCH.leg, ARCH.tube, ARCH.depth) },
  };
  const shared = { uniforms, glslVersion: GLSL3, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor } as const;

  const screen = new BufferGeometry().setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const floor = new Mesh(screen, new ShaderMaterial({ ...shared, vertexShader: floorVert, fragmentShader: floorFrag, depthTest: false, depthWrite: false }));

  const arch = new Mesh(archGeometry(), new ShaderMaterial({ ...shared, vertexShader: archVert, fragmentShader: archFrag }));

  const quad = new InstancedBufferGeometry();
  quad.setAttribute("position", new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (name: string, size: number) => {
    const a = new InstancedBufferAttribute(new Float32Array(COUNT * size), size).setUsage(DynamicDrawUsage);
    quad.setAttribute(name, a);
    return a;
  };
  const aPos = attr("aPos", 3), aRed = attr("aRed", 1), aQuat = attr("aQuat", 4);
  const balls = new Mesh(quad, new ShaderMaterial({ ...shared, vertexShader: ballVert, fragmentShader: ballFrag }));
  [floor, arch, balls].forEach((m, i) => { m.frustumCulled = false; m.renderOrder = i; scene.add(m); });

  let w = 1, h = 1, full = 1;
  const v = new Vector3();
  return {
    camera,
    get ratio() { return gl.getPixelRatio(); },
    resize(width: number, stage: number, canvasHeight: number, ratio: number) {
      [w, h, full] = [width, stage, canvasHeight];
      gl.setPixelRatio(ratio);
      gl.setSize(w, full, false);
    },
    /** Point the camera so one ball radius is `radius` px, with the whole picture moved down by `shift` px. */
    frame(radius: number, shift: number) {
      const dist = h / (2 * Math.tan((FOV * Math.PI) / 360) * radius);
      camera.position.set(0, 1 + Math.sin(PITCH) * dist, Math.cos(PITCH) * dist);
      camera.lookAt(0, 1, 0);
      camera.aspect = w / h;
      camera.near = 1; camera.far = dist * 4;
      camera.setViewOffset(w, h, 0, -shift, w, full);
      camera.updateMatrixWorld();
      uniforms.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      uniforms.uInv.value.copy(uniforms.uVP.value).invert();
      uniforms.uPx.value = 1 / (radius * gl.getPixelRatio());
    },
    /** Screen px to the plane the ball centres rest on. */
    ground(px: number, py: number) {
      v.set((px / w) * 2 - 1, 1 - (py / full) * 2, 0.5).unproject(camera).sub(camera.position);
      return v.clone().multiplyScalar((1 - camera.position.y) / v.y).add(camera.position);
    },
    screen(p: Vector3) {
      v.copy(p).project(camera);
      return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * full };
    },
    /** Distance at which one ball, centred, just covers the farthest corner of the canvas. */
    get cover() {
      const tan = Math.tan((FOV * Math.PI) / 360) * Math.hypot(w / h, (2 * full) / h - 1);
      return 1 / Math.sin(Math.atan(tan) * 1.06);
    },
    draw(list: Ball[], gate: Arch | null, light: Light) {
      const c = camera.position;
      const far = [...list].sort((a, b) => b.p.distanceToSquared(c) - a.p.distanceToSquared(c));
      far.forEach((b, i) => {
        spheres[i].set(b.p.x, b.p.y, b.p.z, b.red);
        aPos.setXYZ(i, b.p.x, b.p.y, b.p.z); aRed.setX(i, b.red); aQuat.setXYZW(i, b.q.x, b.q.y, b.q.z, b.q.w);
      });
      aPos.needsUpdate = aRed.needsUpdate = aQuat.needsUpdate = true;
      quad.instanceCount = uniforms.uN.value = far.length;
      uniforms.uInk.value = light.ink;
      uniforms.uDusk.value = light.dusk;
      uniforms.uPool.value.set(light.pool.x, light.pool.z, light.wide, light.lamp);
      arch.visible = !!gate;
      if (gate) { arch.position.set(gate.x, 0, gate.z); arch.rotation.y = gate.angle; }
      uniforms.uArch.value.set(gate?.x ?? 0, gate?.z ?? 0, gate?.angle ?? 0, gate ? 1 : 0);
      gl.render(scene, camera);
    },
    clear() { gl.clear(); },
  };
}
export type View = ReturnType<typeof createView>;
