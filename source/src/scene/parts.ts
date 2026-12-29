/**
 * The parts of the teardown: 15 layers of a language model (attention, normalising sheet, feed-forward, and again), the ring, the word tiles and the beads.
 * Everything is a rounded block or a ring, drawn in one call for each shape. Raw WebGL2, no library.
 * Use: set p, q, s (and hurt, flat ...) on the parts, give each `b = basis(q)`, then build(list), above(list) and the function solid(canvas) gave.
 */
import { sharpness } from "../sharp";
export type Vec = number[];
type Stud = { x: number; y: number; v: number; side: number; lost: boolean };
type Tile = { word: number; x: number; y: number; w: number; z?: number };
/** Anything that can be drawn. `by` moves the finished picture of it, in pixels right and down, without changing how it is seen. `hurt` from 1 to 2 turns it into the plain red of the page. */
export type Part = { index: number; p: Vec; q: Vec; s: number; b?: Vec; by?: Vec; over?: Vec; cut?: Vec; hurt?: number; ring?: boolean; tiles?: Tile[]; th?: number; w?: number; at?: Vec[] };
export type Layer = Part & { kind: number; broken: boolean; cut: Vec; hurt: number; touch: number; swell: number; flat: number; pulse?: number; h: number; studs: Stud[]; rank: number; red: number };
/** A soft patch of shadow or light: its middle and two half axes. A negative core cuts a clean hole. */
export type Patch = { p: Vec; x: Vec; y: Vec; tint: Vec; core: number; by?: Vec };
/** `sharp`: canvas pixels for one CSS pixel, sharpness() if left out. `size` is in CSS pixels; `stage` is the height the picture is centred in, when the canvas is taller; `lift` is how far below the top of the canvas that stage starts. */
export type Look = { night: number; sun: Vec; patches?: Patch[]; black?: boolean; fog?: number; sweep?: Vec; sharp?: number; size?: { w: number; h: number; stage: number; ratio: number; lift?: number } };
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t, seg = (x: number, a: number, b: number) => clamp((x - a) / (b - a)), ease = (x: number) => x < .5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
const random = (seed: number) => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const COUNT = 15, EYE = 1900;                             // distance of the camera, in CSS pixels: at z = 0 one unit is one pixel
export const BROKEN = [1, 3, 5, 6, 8], GOOD = [...Array(COUNT).keys()].filter((i) => !BROKEN.includes(i));
// A layer is 2 wide with its underside at z = 0. From the top down: attention, normalising sheet, feed-forward, and again.
export const ATTENTION = 0, NORM = 1, FORWARD = 2, HEIGHT = [.05, .032, .125];
export const ROUND = .34, HOLE = .3, PORT = .72, PORT_R = .085;         // corner radius, central hole, and the four small holes for the beads
export const CERAMIC = 0, GLASS = 1, STEEL = 2, BRASS = 3, TILE = 4, BRASS_TILE = 5;
export const GRID = 14, PITCH = .128, STUD = .041, RIBS = 9, RIB = .2;
export const WORDS = "I build AI agents, and the tests that decide if they ship.".split(" ");
export const RING = COUNT, BOARD = COUNT + 1, SHIP = COUNT + 2, BEADS = COUNT + 3, PLACES = 28;

/* ---------- small maths ---------- */
export const turn = (x: number, y: number, z: number, a: number): Vec => [x * Math.sin(a / 2), y * Math.sin(a / 2), z * Math.sin(a / 2), Math.cos(a / 2)];
export const mul = (a: Vec, b: Vec): Vec => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const blend = (a: Vec, b: Vec, t: number): Vec => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1, q = a.map((v, i) => mix(v, b[i] * s, t)), l = Math.hypot(...q); return q.map((v) => v / l); };
/** Rotation as three columns: local x, local y and the layer's normal. */
export const basis = ([x, y, z, w]: Vec): Vec => [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)];
export const lying = (tilt: number, spin: number) => mul(turn(1, 0, 0, -tilt), turn(0, 0, 1, spin));     // normal points up
export const upright = (yaw: number, pitch: number) => mul(turn(1, 0, 0, pitch), turn(0, 1, 0, yaw));    // normal points sideways
export const lerp3 = (a: Vec, b: Vec, t: number): Vec => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const along = (b: Vec, k: number): Vec => [b[6] * k, b[7] * k, b[8] * k], add = (a: Vec, b: Vec, k = 1): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const unit = (v: Vec): Vec => { const l = Math.hypot(...v); return v.map((x) => x / l); };
export const seen = (p: Vec) => { const k = EYE / (EYE - p[2]); return [innerWidth / 2 + p[0] * k, innerHeight / 2 - p[1] * k]; };

export const soft = (x: number) => { x = clamp(x); return x * x * x * (x * (x * 6 - 15) + 10); };      // starts and lands with no jolt
/** A path that leaves `a` at speed `va` and comes to rest at `b`. */
export const glide = (a: Vec, va: Vec, b: Vec, t: number): Vec => { const t2 = t * t, t3 = t2 * t, h = 2 * t3 - 3 * t2 + 1, v = t3 - 2 * t2 + t; return a.map((x, i) => x * h + va[i] * v + b[i] * (1 - h)); };

/* ---------- the parts ---------- */
export const outline = (y: number) => Math.abs(y) <= 1 - ROUND ? 1 : 1 - ROUND + Math.sqrt(Math.max(0, ROUND ** 2 - (Math.abs(y) - 1 + ROUND) ** 2));
export const zigzag = (x: number) => Math.abs(x - Math.floor(x) - .5) * 2 - .5;
/** Which side of the crack a point is on, and how far. The shader has the same function. */
export const crack = (c: Vec, x: number, y: number) => { const t = -x * c[1] + y * c[0]; return x * c[0] + y * c[1] - c[2] + .2 * zigzag(t * .9 + c[3]) + .09 * zigzag(t * 2.7 + c[3] * 2); };
export function makeLayer(kind: number, i: number, broken = false): Layer {
  const rnd = random(i * 71 + 3), a = [.5, .9, 2.6, .35, 2.2][BROKEN.indexOf(i)] ?? 0, m: Layer = { index: i, kind, broken, rank: GOOD.indexOf(i), red: BROKEN.indexOf(i), cut: [Math.cos(a), Math.sin(a), [.3, -.32, .34, .36, -.3][BROKEN.indexOf(i)] ?? 0, i * .37], p: [0, 0, 0], q: [0, 0, 0, 1], s: 1, hurt: 0, touch: 0, swell: 0, flat: 0, h: HEIGHT[kind], studs: [] };
  const col = rnd() * GRID | 0, col2 = rnd() * GRID | 0, off = rnd() * 5 - 2 | 0;
  if (kind === ATTENTION) for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    const x = (c - 6.5) * PITCH, y = (r - 6.5) * PITCH;
    if (Math.hypot(x, y) < HOLE + .09 || Math.hypot(Math.abs(x) - PORT, Math.abs(y) - PORT) < .15 || Math.abs(x) > outline(y) - .07 || Math.min(Math.abs(x), Math.abs(y)) > .75) continue;
    const d = Math.abs(c - r - off), v = clamp(.1 + .3 * rnd() + .75 * Math.exp(-d * d / 1.6) + (c === col ? .55 : c === col2 ? .35 : 0) * rnd());
    m.studs.push({ x, y, v, side: Math.sign(crack(m.cut, x, y)) || 1, lost: broken && (Math.abs(crack(m.cut, x, y)) < .05 || rnd() < .1) });
  }
  return m;
}
export const layers = Array.from({ length: COUNT }, (_, i) => makeLayer(i % 3, i, BROKEN.includes(i)));
/** Height of each layer in a closed stack, measured from the middle of the stack. */
export const closed = (list: { h: number }[]) => { let z = list.reduce((n, m) => n + m.h, 0) / 2; return list.map((m) => z -= m.h); };
export const shut10 = closed(GOOD.map((i) => layers[i]));
export const ring: Part = { index: RING, ring: true, p: [0, 0, 0], q: [0, 0, 0, 1], s: 1, hurt: 0 }, board: Part & { tiles: Tile[] } = { index: BOARD, p: [0, 0, 0], q: [0, 0, 0, 1], s: 1, tiles: [] }, ship: Part = { index: SHIP, p: [0, 0, 0], q: [0, 0, 0, 1], s: 1 }, beads: Part & { at: Vec[] } = { index: BEADS, p: [0, 0, 0], q: [0, 0, 0, 1], s: 1, at: [] };

/* ---------- every part becomes one of two shapes: a rounded block or a ring. 16 numbers each ---------- */
export const STRIDE = 16, bucket = (n: number) => ({ data: new Float32Array(n * STRIDE), used: 0 });
export const set = { block: bucket(300), stud: bucket(2400), bush: bucket(40), port: bucket(120), glass: bucket(40) };
/** where, half size, corner radius, bevel. side: which half of a cracked layer. holes: 1 when the layer's holes go through it. For a ring hx is the inner radius and hy the wall. */
export const put = (to: { data: Float32Array; used: number }, k: number, x: number, y: number, z: number, hx: number, hy: number, hz: number, rad: number, bev: number, mat: number, red = 0, extra = 0, side = 0, holes = 0) => { const d = to.data, o = to.used++ * STRIDE; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = k; d[o + 4] = hx; d[o + 5] = hy; d[o + 6] = hz; d[o + 7] = rad; d[o + 8] = red; d[o + 9] = mat; d[o + 10] = extra; d[o + 11] = side; d[o + 12] = bev; d[o + 13] = holes; };
export const wave = { x: 0, y: 0, time: 0 }, BOTH = [-1, 1], WHOLE = [0];
export function build(list: Part[]) {
  for (const b of Object.values(set)) b.used = 0;
  list.forEach((part, k) => {
    const m = part as Layer;
    if (m.ring) { put(set.bush, k, 0, 0, 0, 1.4, .075, .085, 0, 0, BRASS, m.hurt); return; }
    if (m.index === BOARD) { const th = m.th!; for (const t of m.tiles!) put(set.block, k, t.x, t.y, t.z ?? 0, t.w, th, th * .22, th * .32, th * .1, TILE, 0, t.word); return; }
    if (m.index === SHIP) { put(set.block, k, 0, 0, 0, m.w!, 1, .2, .34, .09, BRASS_TILE, 0, 11); return; }
    if (m.index === BEADS) { for (const b of m.at!) put(set.block, k, b[0], b[1], b[2], b[3], b[3], b[3], b[3], b[3], BRASS); return; }
    const h = m.h, sides = m.broken && m.hurt > .01 ? BOTH : WHOLE, red = m.hurt, base = m.kind === FORWARD ? .055 : h, mat = [STEEL, GLASS, CERAMIC][m.kind];
    for (const side of sides) {
      put(m.kind === NORM ? set.glass : set.block, k, 0, 0, base / 2, 1, 1, base / 2, ROUND, m.kind === NORM ? .008 : .012, mat, red, m.kind === ATTENTION ? 1 + clamp(1 - m.flat) : m.kind === FORWARD ? 3 : 0, side, 1);
      if (m.kind === FORWARD) for (let r = 0; r < RIBS; r++) { const y = (r - 4) * RIB * 1.16, w = RIB * .37; put(set.block, k, 0, y, (base + h) / 2 - .004, outline(Math.abs(y) + w * .7) - .004, w, (h - base) / 2 + .004, .05, .014, mat, red, 4, side, 1); }
    }
    for (const s of m.studs) {
      if (s.lost && m.hurt > .3) continue;
      let v = s.v + .1 * Math.sin(wave.time * 1.3 + s.x * 3 + s.y * 2 + m.index); v += (m.pulse ?? 0) * .35 * (1 - s.v);
      if (m.swell > .01) v += m.swell * (1.1 * Math.exp(-((s.x - wave.x) ** 2 + (s.y - wave.y) ** 2) * 9));
      const top = mix(.016 + .062 * clamp(v, 0, 1.5), .003, m.flat) / 2;
      put(set.stud, k, s.x, s.y, h + top - .003, STUD, STUD, top + .003, STUD, Math.min(.012, top), BRASS, red, v, m.hurt > .01 ? s.side : 0);
    }
    const lip = m.flat > .5 ? .003 : .008;
    const side = (x: number, y: number) => m.broken && m.hurt > .01 ? Math.sign(crack(m.cut, x, y)) : 0;
    put(set.bush, k, 0, 0, h / 2, HOLE, .036, h / 2 + lip, 0, 0, BRASS, red, 0, side(0, 0));
    for (const x of BOTH) for (const y of BOTH) put(set.port, k, x * PORT, y * PORT, h / 2, PORT_R - .008, .026, h / 2 + lip * .8, 0, 0, BRASS, red, 0, side(x * PORT, y * PORT));
  });
  // solid parts are quicker near to far, glass has to be painted far to near
  const { data, used } = set.glass; for (let i = 0; i < used >> 1; i++) for (let j = 0; j < STRIDE; j++) { const a = i * STRIDE + j, b = (used - 1 - i) * STRIDE + j, v = data[a]; data[a] = data[b]; data[b] = v; }
}
/** What hangs over each layer, in that layer's own space: [distance, x, y, size]. Gives the soft shadow between layers. */
export function above(list: Part[]) {
  for (const m of list) {
    const b = m.b ??= basis(m.q); m.over = [99, 0, 0, 1]; if (m.index >= COUNT) continue;
    for (const o of list) if (o !== m && o.index < COUNT) {
      const x = (o.p[0] - m.p[0]) / m.s, y = (o.p[1] - m.p[1]) / m.s, z = (o.p[2] - m.p[2]) / m.s, up = x * b[6] + y * b[7] + z * b[8], lx = x * b[0] + y * b[1] + z * b[2], ly = x * b[3] + y * b[4] + z * b[5];
      if (up > .02 && up < m.over![0] && Math.hypot(lx, ly) < 2.3) m.over = [up, lx, ly, o.s / m.s];
    }
  }
}

/* ---------- words on the tiles: one picture, a line for each word, drawn FINE times larger so that it stays sharp on a 3x screen ---------- */
const CELL = 96, FINE = 2;
export const FONT = `600 56px "Rethink Sans Variable", "Helvetica Neue", Arial, sans-serif`;
export const sheet = document.createElement("canvas"); sheet.width = 512 * FINE; sheet.height = 1152 * FINE; let sheetAge = 0; export const wide = WORDS.map(() => 1);
export function letter() {
  const x = sheet.getContext("2d")!; x.setTransform(FINE, 0, 0, FINE, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, 512, 1152); x.fillStyle = "#fff"; x.font = FONT; x.letterSpacing = "-1.5px"; x.textAlign = "center"; x.textBaseline = "alphabetic";
  WORDS.forEach((w, i) => { x.fillText(w, 256, i * CELL + 66); wide[i] = (x.measureText(w).width / 2 + 25) / (CELL / 2); }); sheetAge++;   // half width, when half the height is 1
}

/* ---------- WebGL renderer ---------- */
export const COMMON = `#version 300 es
precision highp float;
float zigzag(float x) { return abs(fract(x) - .5) * 2. - .5; }
float crack(vec4 c, vec2 p) { float t = dot(p, vec2(-c.y, c.x)); return dot(p, c.xy) - c.z + .2 * zigzag(t * .9 + c.w) + .09 * zigzag(t * 2.7 + c.w * 2.); }
`;
export const VERT = COMMON + `
layout(location=0) in vec4 va; layout(location=1) in vec3 vb;
layout(location=2) in vec4 at; layout(location=3) in vec4 size; layout(location=4) in vec4 look; layout(location=5) in vec4 more;
uniform vec4 place[${PLACES}]; uniform mat3 rot[${PLACES}]; uniform vec4 over[${PLACES}]; uniform vec4 cuts[${PLACES}]; uniform vec2 slide[${PLACES}]; uniform vec2 view; uniform float eye, ring, near;
out vec3 lp, ln, wp; flat out vec4 vover, vlook, vcut, vsize; flat out vec3 mid; flat out float holes; flat out mat3 r;
void main() {
  int k = int(at.w);
  if (ring > .5) { lp = at.xyz + vec3(va.zw * (size.x + size.y * va.x), size.z * va.y); ln = vec3(va.zw * vb.x, vb.y); }
  else { lp = at.xyz + vec3(va.xy * (size.xy - size.w) + va.zw * (size.w - more.x * vb.x), vb.y * (size.z - more.x * vb.z)); ln = vec3(va.zw * (1. - vb.x), vb.y * (1. - vb.z)); }
  mid = at.xyz; vsize = size; vover = over[k]; vlook = look; vcut = cuts[k]; holes = more.y; r = rot[k];
  vec3 p = lp; if (look.w != 0.) { float open = min(look.x, 1.) * look.w, a = open * .09; p.xy = mat2(cos(a), sin(a), -sin(a), cos(a)) * p.xy + vcut.xy * open * .075; p.z += open * .03 * (1. + p.x); }
  wp = place[k].xyz + r * p * place[k].w;
  float w = eye - wp.z; gl_Position = vec4((wp.xy * eye + slide[k] * w) * 2. / view, (w - near) * 1.004 - near, w);
}`;
/** Which way a light of the studio faces, and its two sides. */
const window = (v: Vec) => { const [x, y, z] = unit(v), l = Math.hypot(x, z); return [[x, y, z], [z / l, 0, -x / l], [-x * y / l, l, -y * z / l]].map((a) => `vec3(${a.map((n) => n.toFixed(5))})`).join(); };
export const FRAG = COMMON + `
in vec3 lp, ln, wp; flat in vec4 vover, vlook, vcut, vsize; flat in vec3 mid; flat in float holes; flat in mat3 r;
uniform float eye, night, fog; uniform vec3 sun; uniform vec3 sweep; uniform sampler2D words; out vec4 color;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float cover(vec2 p, float b) { return smoothstep(b, -b, length(max(abs(p) - ${1 - ROUND}, 0.)) - ${ROUND}); }
float panel(vec3 d, vec3 to, vec3 x, vec3 y, vec2 size, float soft) { float f = dot(d, to); if (f <= 0.) return 0.; vec2 p = abs(vec2(dot(d, x), dot(d, y)) / max(f, .05)), s = smoothstep(size + soft, size - soft, p); return s.x * s.y * smoothstep(0., .25, f); }
// The studio: pale ceiling, darker floor and horizon, one big window and one tall strip light.
float studio(vec3 d, float rough) {
  float s = .06 + rough * .9, c = mix(mix(.34, .1, night), mix(.88, .4, night), smoothstep(-.8, .9, d.y));
  c *= 1. - .6 * (1. - rough) * exp(-pow((d.y + .08) / (.16 + rough * .5), 2.));
  c += panel(d, ${window([-.45, .75, .5])}, vec2(.55, .42), s) * mix(.75, 1.25, night) / (1. + rough);
  c += panel(d, ${window([.95, .15, .28])}, vec2(.18, .9), s) * mix(.5, .8, night) / (1. + rough);
  c += panel(d, ${window([-.9, .1, .42])}, vec2(.1, .9), s) * mix(.35, .6, night) / (1. + rough);
  return c;
}
vec3 stud(vec2 p) {   // the nearest stud, and 1 if there is none in that place
  vec2 c = clamp(round(p / ${PITCH} + 6.5), 0., 13.) - 6.5; c *= ${PITCH}; vec2 e = abs(c);
  if (length(c) < ${HOLE + .09} || length(e - ${PORT}) < .15 || length(max(e - ${1 - ROUND}, 0.)) > ${ROUND - .06} || min(e.x, e.y) > .75) return vec3(c, 1.);
  return vec3(c, 0.);
}
void main() {
  if (holes > .5 && (length(lp.xy) < ${HOLE + .012} || length(abs(lp.xy) - ${PORT}) < ${PORT_R + .006})) discard;
  float cut = vlook.w == 0. ? 9. : crack(vcut, lp.xy) * vlook.w; if (holes > .5 && cut < 0.) discard;
  int mat = int(vlook.y + .5); bool inside = !gl_FrontFacing; if (inside && (vlook.w == 0. || mat == ${GLASS})) discard;
  if (vlook.x >= 2.) { color = vec4(.9098, .251, .1098, 1.); return; }
  vec3 n0 = normalize(ln); if (inside) n0 = normalize(vec3(-vcut.xy * vlook.w, .15));
  float red = min(vlook.x, 1.), plain = max(vlook.x - 1., 0.), extra = vlook.z, top = smoothstep(.5, .95, n0.z), metal = 0., rough = .5, ao = 1., lit = 1., alpha = 1.; vec3 base, l = sun * r;
  if (mat == ${CERAMIC}) { base = vec3(1.1, 1.09, 1.065); rough = .16; }
  else if (mat == ${GLASS}) { base = vec3(.13, .125, .125); rough = .02; }
  else if (mat == ${STEEL}) { base = vec3(.7, .71, .73); metal = .92; rough = .3; float f = (lp.y + lp.z) * 200., s = smoothstep(1.1, .3, fwidth(f)); if (s > 0.) { s *= grain(vec2(lp.x * 5., f)) - .5; base *= 1. + s * .22; n0 = normalize(n0 + vec3(0, s * .16, 0) * abs(n0.z)); } }
  else if (mat == ${TILE}) { base = vec3(.95, .945, .93); rough = .3; }
  else { base = vec3(.93, .7, .38) * mix(1., 1.18, night); metal = .92; rough = mat == ${BRASS} ? .2 : .32; if (mat == ${BRASS_TILE}) { float s = grain(vec2(lp.x * 4., lp.y * 90.)) - .5; base *= 1. + s * .12; } }
  if (mat == ${TILE} || mat == ${BRASS_TILE}) {
    vec2 uv = (lp.xy - mid.xy) / vsize.y; float ink = texture(words, vec2(.5 + uv.x * ${CELL / 1024}, (extra + .5 - uv.y * .5) / 12.)).r * step(.9, n0.z);
    base = mix(base, vec3(.05, .05, .055), ink); metal *= 1. - ink;
  }
  // light kept away by the part's own relief: studs on the steel, ribs on the ceramic
  if (extra > 1.01 && extra < 2.1 && mat == ${STEEL} && top > .1) {
    float up = extra - 1.; vec2 s = l.xy / max(l.z, .25) * .055, p = lp.xy; vec3 o = stud(p); ao = mix(1., .35 + .65 * smoothstep(${STUD - .004}, ${STUD + .05}, length(p - o.xy) + o.z), up);
    o = stud(p + s * .6); float hit = length(p + s * clamp(dot(o.xy - p, s) / dot(s, s), .33, 1.) - o.xy) + o.z; lit = 1. - smoothstep(${STUD + .006}, ${STUD - .006}, hit) * up * .85;
  }
  if (holes > .5 && extra > 2.9 && extra < 3.1) { float w = abs(fract(lp.y / ${RIB * 1.16} + .5) - .5) * ${RIB * 1.16} - ${RIB * .37}; if (top > .1) { float in_ = cover(lp.xy * 1.05, .03); ao = mix(1., .34 + .4 * smoothstep(0., .05, w), in_); lit = mix(1., .35, in_); } }
  if (holes > .5 && extra > 3.9) ao = mix(mix(.45, 1., smoothstep(.05, .125, lp.z)), 1., max(top, abs(n0.x)));
  if (mat == ${BRASS} && vsize.w > 0. && vsize.w < .045) ao = mix(mix(.35, 1., smoothstep(0., .05, lp.z - .05)), 1., top);
  // the layer above
  float gap = max(vover.x - lp.z, .003), wideness = vover.w; vec2 o = vover.yz - n0.xy * .08;   // a side face looks out past the edge above it
  float sky = 1. - .82 * cover((lp.xy - o) / wideness, .06 + gap * 1.5) / (1. + gap * 1.6) * mix(.15, 1., max(n0.z, 0.));
  lit *= 1. - .9 * cover((lp.xy + l.xy / max(l.z, .25) * gap - o) / wideness, .03 + gap * .35) * smoothstep(-.2, .3, l.z);
  vec3 n = r * n0, v = normalize(vec3(0, 0, eye) - wp);
  base = mix(base, vec3(.93, .135, .04) * mix(1., .72, metal * .6), red); metal = mix(metal, .25, red); rough = mix(rough, max(rough, .24), red);
  float light = max(dot(n, sun), 0.) * lit, amb = mix(mix(.58, .24, night), mix(.9, .5, night), n.y * .5 + .5) * sky * ao;
  float fres = pow(1. - max(dot(n, v), 0.), 5.), spec = studio(reflect(-v, n), rough) * mix(sky, 1., .22) * ao * mix(.6, 1., lit);
  vec3 body = base * (amb + light * mix(.5, 1.15, night)) * mix(1., 1.2, red), f0 = mix(vec3(.045), base, metal);
  vec3 c = body * (1. - metal * .88) + spec * (f0 + (1. - f0) * fres * (1. - rough * .7)) * mix(1., 1.16, metal);
  if (mat == ${GLASS}) {
    float edge = 1. - top; alpha = mix(mix(.6, .92, clamp(fres * 2., 0., 1.)), .9, edge); alpha = mix(alpha, .84, red);
    c += edge * (1. - red) * mix(.13, .2, night) * smoothstep(.0, .03, lp.z) + spec * .05;
  }
  if (inside) c = mix(c, vec3(.5, .06, .02), red * .75); else if (red > .01 && cut < .03) c += red * vec3(.35, .12, .08) * smoothstep(.03, .0, cut);
  // the light that runs around the edge in the loader
  if (sweep.z > 0. && vsize.w > .3) c += sweep.z * exp(-(1. - dot(normalize(lp.xy), sweep.xy)) * 22.) * (1. - abs(n0.z) * .75) * (mat == ${CERAMIC} ? .75 : 1.1) * vec3(1., .97, .92);
  c *= fog > 0. ? exp(-max(eye - wp.z - 700., 0.) * fog) : 1.;
  c = c / (1. + .16 * c * c);
  color = mix(vec4(pow(c, vec3(1. / 1.12)) * alpha, alpha), vec4(.9098, .251, .1098, 1.), plain);
}`;
// Soft patches: shadows and pools of light on a floor or wall, and the clean hole the loader opens.
export const PATCH_V = `#version 300 es
layout(location=0) in vec2 c; uniform vec3 mid, ax, ay; uniform vec2 view, slide; uniform float eye; out vec2 p;
void main() { p = c; vec3 w = mid + ax * c.x + ay * c.y; float d = eye - w.z; gl_Position = vec4((w.xy * eye + slide * d) * 2. / view, (d - 30.) * 1.004 - 30., d); }`;
export const PATCH_F = `#version 300 es
precision highp float; in vec2 p; uniform vec4 tint; uniform float core; out vec4 color;
void main() { float a = smoothstep(1., core, length(p)); a *= a; float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9, 78.2))) * 43758.5); a = max(0., a * tint.a + (n - .5) / 200. * step(.004, a)); color = vec4(tint.rgb * a, a) * step(0., core); }`;
/** A rounded block: corners with `turns` steps, bevel with `steps`. Seven numbers a point, see the vertex shader. */
export function blockMesh(turns: number, steps: number) {
  const pts: number[] = [], tri: number[] = [], round: Vec[] = [], rows: Vec[] = [];
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], q) => { for (let j = 0; j <= turns; j++) { const a = (q + j / turns) * Math.PI / 2; round.push([x, y, Math.cos(a), Math.sin(a)]); } });
  for (const z of [-1, 1]) for (let j = 0; j <= steps; j++) { const f = (z < 0 ? steps - j : j) / steps * Math.PI / 2; rows.push([1 - Math.cos(f), z, 1 - Math.sin(f)]); }
  for (const r of rows) for (const c of round) pts.push(...c, ...r);
  const n = round.length; for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + (i + 1) % n; tri.push(a, b, b + n, a, b + n, a + n); }
  const low = pts.length / 7; pts.push(0, 0, 0, 0, 1, -1, 0, 0, 0, 0, 0, 1, 1, 0); const last = (rows.length - 1) * n;
  for (let i = 0; i < n; i++) tri.push(low, (i + 1) % n, i, low + 1, last + i, last + (i + 1) % n);
  return [pts, tri];
}
export function ringMesh(turns: number, steps: number) {
  const pts: number[] = [], tri: number[] = [], pow = (v: number) => Math.sign(v) * Math.abs(v) ** .45;
  for (let i = 0; i < turns; i++) for (let j = 0; j < steps; j++) { const a = i / turns * Math.PI * 2, f = (j + .5) / steps * Math.PI * 2; pts.push(.5 + .5 * pow(Math.cos(f)), pow(Math.sin(f)), Math.cos(a), Math.sin(a), Math.cos(f), Math.sin(f), 0); }
  for (let i = 0; i < turns; i++) for (let j = 0; j < steps; j++) { const a = i * steps + j, b = (i + 1) % turns * steps + j, c = i * steps + (j + 1) % steps, d = (i + 1) % turns * steps + (j + 1) % steps; tri.push(a, b, d, a, d, c); }
  return [pts, tri];
}
/** Null when the device cannot draw this: no WebGL2, too few uniforms, or a shader it refuses. */
export function solid(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" }); if (!gl || gl.isContextLost() || gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) < PLACES * 7 + 6) return null;
  let works = true;
  const make = (v: string, f: string) => {
    const p = gl.createProgram();
    ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const).forEach(([t, s]) => { const o = gl.createShader(t); if (!o) { works = false; return; } gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); });
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { works = false; console.warn(gl.getProgramInfoLog(p)); }
    const u: Record<string, WebGLUniformLocation | null> = {}; return { p, u: (n: string) => u[n] ??= gl.getUniformLocation(p, n) }; };
  const main = make(VERT, FRAG), patch = make(PATCH_V, PATCH_F); if (!works) return null;
  const load = (type: number, data: AllowSharedBufferSource | number, use: number) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data as number, use); return b; };
  const shape = ([pts, tri]: number[][], from: { data: Float32Array; used: number }, ringed: number) => {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); load(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 16); load(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tri), gl.STATIC_DRAW);
    const live = load(gl.ARRAY_BUFFER, from.data.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 2); gl.vertexAttribPointer(i + 2, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(i + 2, 1); }
    return () => { if (!from.used) return; gl.bindVertexArray(vao); gl.uniform1f(main.u("ring"), ringed); gl.bindBuffer(gl.ARRAY_BUFFER, live); gl.bufferSubData(gl.ARRAY_BUFFER, 0, from.data, 0, from.used * STRIDE); gl.drawElementsInstanced(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0, from.used); };
  };
  const fine = blockMesh(8, 3), solids = [shape(fine, set.block, 0), shape(blockMesh(3, 1), set.stud, 0), shape(ringMesh(96, 12), set.bush, 1), shape(ringMesh(20, 8), set.port, 1)], glass = shape(fine, set.glass, 0);
  const flat = gl.createVertexArray(); gl.bindVertexArray(flat); load(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const place = new Float32Array(PLACES * 4), rot = new Float32Array(PLACES * 9), over = new Float32Array(PLACES * 4), cuts = new Float32Array(PLACES * 4), slide = new Float32Array(PLACES * 2), tex = gl.createTexture(); let age = -1;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return (list: Part[], o: Look) => {
    const { w: W, h: H, stage, ratio: d, lift = 0 }: NonNullable<Look["size"]> = o.size ?? { w: innerWidth, h: innerHeight, stage: innerHeight, ratio: o.sharp ?? sharpness() }, up = (H - stage) / 2 - lift, w = Math.round(W * d), h = Math.round(H * d); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (age !== sheetAge) { age = sheetAge; gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet); gl.generateMipmap(gl.TEXTURE_2D); }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, o.black ? 1 : 0); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE); gl.useProgram(patch.p); gl.bindVertexArray(flat); gl.uniform2f(patch.u("view"), W, H); gl.uniform1f(patch.u("eye"), EYE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const s of o.patches ?? []) { if (s.core < 0) gl.disable(gl.BLEND); gl.uniform2f(patch.u("slide"), s.by?.[0] ?? 0, up - (s.by?.[1] ?? 0)); gl.uniform3fv(patch.u("mid"), s.p); gl.uniform3fv(patch.u("ax"), s.x); gl.uniform3fv(patch.u("ay"), s.y); gl.uniform4fv(patch.u("tint"), s.tint); gl.uniform1f(patch.u("core"), s.core); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.useProgram(main.p);
    list.forEach((m, k) => { place.set(m.p, k * 4); place[k * 4 + 3] = m.s; rot.set(m.b!, k * 9); over.set(m.over!, k * 4); if (m.cut) cuts.set(m.cut, k * 4); slide[k * 2] = m.by?.[0] ?? 0; slide[k * 2 + 1] = up - (m.by?.[1] ?? 0); });
    gl.uniform4fv(main.u("place"), place); gl.uniformMatrix3fv(main.u("rot"), false, rot); gl.uniform4fv(main.u("over"), over); gl.uniform4fv(main.u("cuts"), cuts); gl.uniform2fv(main.u("slide"), slide);
    gl.uniform2f(main.u("view"), W, H); gl.uniform1f(main.u("eye"), EYE);
    // As far away as the nearest part allows: some browsers give a depth buffer so coarse that thin parts would sink into the ones below.
    gl.uniform1f(main.u("near"), clamp(Math.min(...list.map((m) => EYE - m.p[2] - m.s * (m.index === BOARD ? 60 : m.index === SHIP || m.index === BEADS ? 4 : 1.7))) * .9, 30, 1500)); gl.uniform1f(main.u("night"), o.night); gl.uniform1f(main.u("fog"), o.fog ?? 0); gl.uniform3fv(main.u("sun"), o.sun); gl.uniform3fv(main.u("sweep"), o.sweep ?? [1, 0, 0]);
    solids.forEach((f) => f()); gl.enable(gl.BLEND); glass(); gl.disable(gl.BLEND);
  };
}

