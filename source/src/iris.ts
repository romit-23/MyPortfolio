import TURNING from "./iris.glsl?raw";

/** The blades of the loader's iris, for both drawings: the ring turning (iris.glsl) and the opening (FRAG below), so the two match. */
export const BLADES = /* glsl */ `
float hash(float x) { return fract(sin(x * 127.1) * 43758.5); }
float grain(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.), f * f * (3. - 2. * f)); }
// Distance to the opening (negative inside it), and the blade that covers p.
float blades(vec2 p, float O, out float seam, out vec2 dir) {
  float a = O * O * 1.25, ph = O * 1.1 + .2, inside = -9.; const float N = 9.;
  seam = 9.; dir = vec2(0.);
  for (float i = 0.; i < N; i++) {
    float t = ph + i * 6.2831853 / N, u = t + 6.2831853 / N;
    vec2 n = vec2(cos(t), sin(t)), m = vec2(cos(u), sin(u));
    float d = dot(p, n) - a, e = dot(p, m) - a;
    inside = max(inside, d);
    if (d > 0. && e <= 0.) { seam = -e; dir = n; }
  }
  return inside;
}
// Dark steel, brushed along each blade.
vec3 bladeColour(vec2 p, vec3 rd, vec3 l, float L, float h, float seam, vec2 dir) {
  vec3 n = normalize(vec3(-dir * .24 + vec2(dir.y, -dir.x) * .1, 1.)), t = normalize(vec3(dir.y, -dir.x, 0.));
  float across = dot(p, dir), g = grain(across * 230.) * .5 + grain(across * 520. + 7.) * .5;
  float e = smoothstep(0., .10, seam), edge = smoothstep(.99, .82, length(p)), th = dot(t, normalize(l - rd));
  vec3 c = vec3(.034, .0355, .040) * (pow(clamp(dot(n, l) * .9 + .08, 0., 1.), 1.8) * (.30 + .70 * e) * (.25 + .75 * edge) + .02) * (.80 + .40 * g);
  c += vec3(.040, .042, .048) * pow(max(1. - th * th, 0.), 26.) * (.35 + .65 * e) * edge * (.6 + .8 * g) * L;
  c += pow(max(dot(reflect(rd, n), l), 0.), 16.) * .045 * (.4 + .6 * e) * edge * (.7 + .6 * g) * L;
  return c * smoothstep(0., .14, L) + (smoothstep(.10, 0., h) * .010 + smoothstep(.010, 0., h) * .10) * L;
}
vec3 encode(vec3 c) { return pow(clamp((1. - exp(-c * 1.55)) / (1. - exp(-1.55)), 0., 1.), vec3(1. / 2.2)); }
`;
/** The pictures show this much on each side of the middle, where the ring's outer edge is 1.1. The camera starts FAR away. */
export const REACH = 1.25;
const FAR = 5.2, TAN = 0.29;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform float O, D, A; uniform int S; uniform sampler2D ring; out vec4 o;
${BLADES}
vec4 look(vec2 at) {
  vec2 uv = (at * 2. - R) / min(R.x, R.y) * ${TAN}, p = uv * D, dir;
  float seam, px = 2. * ${TAN} * D / min(R.x, R.y), a = 1.;
  vec3 c = vec3(0.), l = normalize(vec3(-.409, .514, .752));
  if (length(p) < 1.05) {
    // The blades turn by A inside the ring, and by 1.1 * O as they open. The light goes with them, so each blade keeps its shade.
    mat2 turn = mat2(cos(A), sin(A), -sin(A), cos(A)), with = mat2(cos(1.1 * O), sin(1.1 * O), -sin(1.1 * O), cos(1.1 * O));
    p = p * turn;
    float h = blades(p, O, seam, dir);
    c = encode(bladeColour(p, normalize(vec3(uv * turn, -1.)), vec3(with * l.xy, l.z), 1., h, seam, dir));
    p = turn * p;
    a = smoothstep(-px, px, h);
  }
  vec4 t = texture(ring, p / ${REACH} * vec2(.5, -.5) + .5, S == 4 ? -1. : -.5);
  if (max(abs(p.x), abs(p.y)) < ${REACH}) { a = max(a, t.a); c = mix(c, t.rgb / max(t.a, .001), t.a); }
  return vec4(c * a, a);
}
// Four looks per pixel on ordinary screens keep the blade edges and the brushed lines clean. Sharp screens need one.
void main() {
  if (S == 1) { o = look(gl_FragCoord.xy); return; }
  o = (look(gl_FragCoord.xy + vec2(.125, .375)) + look(gl_FragCoord.xy + vec2(-.375, .125)) + look(gl_FragCoord.xy + vec2(-.125, -.375)) + look(gl_FragCoord.xy + vec2(.375, -.125))) * .25;
}`;

/** `turn` draws the ring turning to face you, `draw` the opening. Both take 0 to 1, so the caller's clock is the only clock: nothing can be cut short. */
export type Iris = { turn(t: number): void; draw(t: number, angle?: number): number; free(): void; lost(): boolean };
/** How far the light and the ring are: it starts and ends gently. */
function pace(t: number) {
  const ease = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2, settle = (t < 0.75 ? t : t - (t - 0.75) ** 2 * 2) / 0.875;
  return ease * 0.4 + settle * 0.6;
}
/** The camera at t (0 to 1): how far the blades have moved, how far away it is, and the size of the opening in px. */
function camera(t: number) {
  const e = 0.5 - Math.cos(Math.PI * t) / 2, d = FAR * 0.05 ** (e ** 1.5), unit = Math.min(innerWidth, innerHeight) / 2 / (TAN * d);
  return { e, d, unit, size: Math.min(1.25 * e * e, 0.93) * unit };
}
/** The loader, drawn live. `draw` also takes how far the blades have turned, and gives the size of the opening in px. Null where there is no WebGL. */
export function createIris(canvas: HTMLCanvasElement, ring: HTMLImageElement): Iris | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false });
  if (!gl) return null;
  const build = (frag: string) => {
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){gl_Position=vec4(gl_VertexID==1?3:-1,gl_VertexID==2?3:-1,0,1);}"], [gl.FRAGMENT_SHADER, frag]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    return program;
  };
  const turning = build(TURNING.replace("//BLADES", BLADES)), opening = build(FRAG);
  for (const p of [turning, opening]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ring);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
  const at = (p: WebGLProgram, names: string[]) => names.map((n) => gl.getUniformLocation(p, n));
  const [tR, tL, tT, tS] = at(turning, ["R", "L", "T", "S"]), [oR, oO, oD, oA, oS] = at(opening, ["R", "O", "D", "A", "S"]);
  const start = (p: WebGLProgram, R: WebGLUniformLocation | null) => {
    const ratio = Math.min(devicePixelRatio, 2), w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.useProgram(p); gl.uniform2f(R, w, h);
    return ratio < 1.5;
  };
  return {
    lost: () => gl.isContextLost(),
    // Given back at once, or the browser does it later, in the middle of the first scroll.
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
    turn(t) {
      gl.uniform1i(tS, start(turning, tR) ? 4 : 2); gl.uniform1f(tL, pace(t)); gl.uniform1f(tT, TAN);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    draw(t, angle = 0) {
      const { e, d, size } = camera(t);
      gl.uniform1i(oS, start(opening, oR) ? 4 : 1); gl.uniform1f(oO, e); gl.uniform1f(oD, d); gl.uniform1f(oA, angle);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return size;
    },
  };
}

/** The same without WebGL: a picture of the closed iris turns and grows, and the loader is cut open in the shape the blades leave. */
export function createFlat(loader: HTMLElement): Iris {
  const film = loader.querySelector<HTMLElement>(".film")!;
  return { lost: () => false, free() {}, turn(t) {
    const l = pace(t), away = 1 - l;
    film.style.opacity = String(l);
    film.style.transform = `perspective(${Math.min(innerWidth, innerHeight) / 2 / TAN}px) rotateY(${away * away * (3 - 2 * away) * 0.72}rad)`;
  }, draw(t, angle = 0) {
    const { e, d, size } = camera(t), w = innerWidth, h = innerHeight, r = size / Math.cos(Math.PI / 9);
    film.style.opacity = "1";
    film.style.transform = `rotate(${-angle}rad) scale(${FAR / d})`;
    const hole = Array.from({ length: 10 }, (_, i) => { const a = 1.1 * e + 0.2 + angle + (i % 9 + 0.5) * Math.PI * 2 / 9; return `${w / 2 + r * Math.cos(a)}px ${h / 2 - r * Math.sin(a)}px`; });
    loader.style.clipPath = size > 0.5 ? `polygon(evenodd, 0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, 0 0, ${hole.join()}, 0 0)` : "";
    return size;
  } };
}
