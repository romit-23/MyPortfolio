import { sharpness } from "./sharp";
import { EYE, GOOD, HOLE, above, add, along, basis, build, closed, ease, layers, lying, makeLayer, mix, seg, solid, unit, wave } from "./scene/parts";

/** `turn` draws the closed object, `draw` the way in, for t from 0 to 1. `laps` is how often the light has run round the edge. The caller's clock is the only clock:
 *  nothing can be cut short. draw(0, laps) is the same picture as turn(laps), so the way in can start at any moment. `sharp`: the most canvas pixels for one CSS pixel. */
export type Opening = { turn(laps: number, sharp?: number): void; draw(t: number, laps: number, sharp?: number): number; free(): void; lost(): boolean };

const TILT = 0.8, SPIN = 0.62, LIFT = 0.17, LIGHT = 2.4, sun = unit([-0.6, 0.42, 0.6]);
const rest: number[] = closed(GOOD.map((i: number) => layers[i])), END = rest.length - 1;
/** How far the object has turned by itself. It starts gently, because the picture before it stands still. */
const spun = (laps: number) => 0.3 * (laps - (1 - Math.exp(-3 * laps)) / 3);
/** The camera and the object at t. s: half the width of the object in px. radius: of the last hole, in px. At the end the whole screen fits in it. */
function way(t: number) {
  const p = mix(0.25, 1, t), s = Math.min(innerWidth * 0.34, innerHeight * 0.29), face = ease(seg(p, 0.27, 0.56)), gap = s * (0.035 * seg(p, 0.25, 0.29) + ease(seg(p, 0.29, 0.62)));
  const far = EYE + s * (rest[0] - rest[END]) + gap * END, near = HOLE * 0.97 * s * EYE / (Math.hypot(innerWidth, innerHeight) * 0.53);
  // The distance shrinks by the same share each moment.
  const f = seg(p, 0.34, 1), shift = far - far * (near / far) ** (f * f * (1.6 - 0.6 * f)), tilt = TILT * (1 - face), z = shift - s * rest[0] * face;
  return { p, s, face, gap, tilt, z, radius: HOLE * s * EYE / (EYE - z - Math.cos(tilt) * (s * rest[END] - gap * END * mix(0.5, 1, face))) };
}

/** The loader, drawn live with the parts of the page's own object. `draw` gives the radius of the opening in px. Null where there is no WebGL.
 *  `round`: light on the whole edge at once, for the picture lit.webp (scripts/closed.mjs). */
export function createOpening(canvas: HTMLCanvasElement, round = false): Opening | null {
  const paint = solid(canvas), gl = paint && canvas.getContext("webgl2");
  if (!paint || !gl) return null;
  const stack = GOOD.map((i: number, n: number) => Object.assign(makeLayer(layers[i].kind, i), { index: n }));
  const show = (t: number, laps: number, sharp = sharpness()) => {
    const { p, s, face, gap, tilt, z, radius } = way(t), q = lying(tilt, SPIN - spun(laps)), b = basis(q), flat = 1 - ease(seg(p, 0.27, 0.45));
    stack.forEach((m, i) => Object.assign(m, { q, b, s, flat, p: add([0, LIFT * s * (1 - face), z], along(b, s * rest[i] + gap * mix(END / 2 - i, -i, face))) }));
    const list = stack.filter((m) => m.p[2] < EYE - 40), size = (HOLE + 0.03) * s;
    const hole = p > 0.4 ? [{ p: stack[END].p, x: b.slice(0, 3).map((v) => v * size), y: b.slice(3, 6).map((v) => v * size), tint: [0, 0, 0, 0], core: -1 }] : [];
    const run = 5.6 - laps * Math.PI * 2, light = LIGHT * seg(laps, 0, 0.15) * (1 - seg(p, 0.3, 0.42));
    // The page's object uses the same buffers: these three stay together.
    const { time } = wave;
    wave.time = 0; build(list); above(list); wave.time = time;
    paint(list, { black: true, sharp, night: mix(0.7, 0.9, face), fog: 0.0002, sun, patches: hole, sweep: round ? [0, 0, LIGHT * Math.exp(22)] : [Math.cos(run), Math.sin(run), light] });
    return radius;
  };
  show(0, 0);
  if (gl.getError()) return null;
  return {
    turn: (laps, sharp) => { show(0, laps, sharp); }, draw: show,
    lost: () => gl.isContextLost(),
    // Given back at once, or the browser does it later, in the middle of the first scroll.
    free: () => gl.getExtension("WEBGL_lose_context")?.loseContext(),
  };
}

// Where the hole of the top layer is in closed.webp: up from the middle, its radius, and how flat it looks. In parts of the picture's side. scripts/closed.mjs prints them.
const UP = 0.1188, RADIUS = 0.0892, FLAT = 0.664, SIDE = 1 / 0.29;
/** The same without WebGL: the picture comes closer, and the loader is cut open in the hole of the top layer. The opening is as large as the live one at every moment, so the two can change places. */
export function createFlat(loader: HTMLElement): Opening {
  const film = loader.querySelector<HTMLElement>(".film")!, lit = film.querySelector<HTMLImageElement>(".lit")!;
  lit.src = "./loader/lit.webp";
  const show = (t: number, laps: number) => {
    const { p, s, face, radius } = way(t), w = innerWidth, h = innerHeight, side = s * SIDE, up = UP * side;
    // The hole in the picture is always a little larger than the opening, and grows with it.
    const k = Math.cbrt(1 + (radius / (RADIUS * side)) ** 3 * seg(p, 0.29, 0.6)), round = mix(1, 1 / FLAT, face), y = up * (1 - face), sway = Math.sin(spun(laps) * 2) * 0.16 * (1 - face);
    film.style.transformOrigin = `50% ${50 - UP * 100}%`;
    film.style.transform = `translateY(${up - y}px) perspective(${side * 2.6}px) scale(${k}, ${k * round}) rotateY(${sway}rad)`;
    lit.style.opacity = String(seg(laps, 0, 0.15) * (1 - seg(p, 0.3, 0.42)));
    // The light runs the same way round as the live one.
    lit.style.setProperty("--at", `${laps * 360 + 94}deg`);
    const r = radius * ease(seg(p, 0.38, 0.56));
    const edge = Array.from({ length: 65 }, (_, i) => { const a = i / 32 * Math.PI; return `${w / 2 + r * Math.cos(a)}px ${h / 2 - y + r * FLAT * round * Math.sin(a)}px`; });
    loader.style.clipPath = r > 0.5 ? `polygon(evenodd, 0 0, ${w}px 0, ${w}px ${h}px, 0 ${h}px, 0 0, ${edge.join()}, 0 0)` : "";
    return radius;
  };
  return { lost: () => false, free() {}, turn: (laps) => { show(0, laps); }, draw: show };
}
