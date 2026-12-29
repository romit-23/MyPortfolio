import {
  ATTENTION, BROKEN, COUNT, EYE, FORWARD, GOOD, HEIGHT, PORT, WORDS, above, add, along, basis, beads, blend, board, clamp, closed, ease, glide, layers, lerp3,
  lying, makeLayer, mix, mul, ring, seg, ship, shut10, soft, turn, upright, wide, type Layer, type Part, type Patch, type Vec,
} from "./parts";

export type Box = { left: number; right: number; top: number; bottom: number };
/** Boxes are measured on the page: the hero's from the top of the hero, the statement's and the gate's from the top of their stage, contact's from the bottom of the page less one screen. */
export type Room = { W: number; H: number; rem: number; edge: number; h1: Box; role: Box; label: number; words: Box; wordsMiddle: number; copy: Box | null; links: Box | null; blocked: Box; passed: Box; hello: Box; reach: Box };
/** What is drawn together, near parts first. `y` is how far the page has moved it. */
export type Group = { name: string; list: Part[]; patches: Patch[]; y: number; r: number };

/** Follows a value softly, never faster than `most` a second and with no jolt, whatever the scroll does. */
export class Follow {
  v = 0;
  constructor(public most: number, private quick = 5, public x = 0, private near = 2e-4) {}
  step(to: number, dt: number) {
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120), want = clamp((to - this.x) * this.quick, -this.most, this.most);
      this.v += (want - this.v) * (1 - Math.exp(-h * this.quick * 4)); this.x += this.v * h;
    }
    if (Math.abs(to - this.x) < this.near && Math.abs(this.v) < this.near * 10) this.snap(to);
    return this.x;
  }
  snap(to: number) { this.x = to; this.v = 0; }
  still(to: number) { return this.x === to && !this.v; }
}

/** Goes where the page goes while that is slow. When the page is flicked it gets up to speed and stops again gently, and catches up. */
export class Carry {
  y = 0; private v = 0; private free = true;
  /** `held`: on its way from one part of the page to another. When it has arrived it is fixed to the page again. */
  step(to: number, dt: number, held: boolean) {
    const gap = to - this.y, push = 840 * 60, most = 2700;
    if ((!held && this.free) || !dt) { this.v = dt ? clamp(gap / dt, -most, most) : 0; this.y = to; return to; }
    const want = Math.sign(gap) * Math.min(Math.abs(gap) / dt, Math.sqrt(1.6 * push * Math.abs(gap)), most);
    this.v += clamp(want - this.v, -push * dt, push * dt); this.y += this.v * dt;
    this.free = Math.abs(to - this.y) < .5; if (this.free) this.y = to;
    return this.y;
  }
  snap(to: number) { this.y = to; this.v = 0; this.free = true; }
  get moving() { return !this.free; }
}

const TILT = 1.17, INK = [.02, .022, .03];
/** From the ring to its place, while this many others follow it through. */
const FLIGHT = 3.6;
/** The run in layers: the first reaches the ring at 0, the last lands at LAND, the ten have shut into one at RUN. */
export const START = -1.2, LAND = COUNT - 1 + FLIGHT, RUN = LAND + 1.9;
const TOPS = layers.slice(1).reduce((n, m) => n + m.h, 0);
/** The one that leaves the tower and shows its damage beside the statement. */
export const LONE = 3, lone = makeLayer(ATTENTION, LONE, true);
export const ten = GOOD.map((i) => makeLayer(layers[i].kind, i));
const clip = Array.from({ length: 8 }, (_, i) => makeLayer(ATTENTION, 30 + i)), dotLayer = makeLayer(FORWARD, 8, true), rollLayer = makeLayer(ATTENTION, 0), seamLayer = makeLayer(ATTENTION, 9), rest = ten.map((m) => makeLayer(m.kind, m.index));

export type Layout = ReturnType<typeof layout>;
export function layout(o: Room) {
  const { W, H, rem, edge } = o, tall = W / H < .95;
  /** The point at depth z that is seen at pixel x, y. */
  const at = (x: number, y: number, z = 0): Vec => { const k = (EYE - z) / EYE; return [(x - W / 2) * k, (H / 2 - y) * k, z]; };

  // Opening: a row of words at the foot, the tower above it, the next word on top.
  const bar = 4.9 * rem, th = board.th = tall ? clamp(W * .026, 12.5, 24) : clamp(H * .0255, 13, 30), gap = th * .3, n = WORDS.length - 1, floor = tall ? o.h1.top - rem * 1.1 : H - Math.max(1.1 * rem, .03 * H);
  const split = (rows: number) => { const all = Array.from({ length: n }, (_, i) => i), per = rows === 1 ? n : rows === 2 ? 6 : 4; return Array.from({ length: rows }, (_, r) => all.slice(r * per, (r + 1) * per)); };
  const wideOf = (row: number[]) => row.reduce((s, i) => s + wide[i] * th * 2 + gap, -gap), space = tall ? W - 2 * edge : W - edge * .6 - o.role.right - 1.5 * rem;
  const rows = [1, 2, 3].map(split).find((r) => (!tall || r.length > 1) && Math.max(...r.map(wideOf)) <= space) ?? split(3);
  const rowWide = Math.max(...rows.map(wideOf)), tilesHigh = rows.length * (th * 2 + gap) - gap;
  board.tiles = rows.flatMap((row, r) => { let X = -wideOf(row) / 2; return row.map((i) => { X += wide[i] * th; const t = { word: i, x: X, y: (rows.length / 2 - .5 - r) * (th * 2 + gap), w: wide[i] * th }; X += wide[i] * th + gap; return t; }); });
  const boardY = floor - tilesHigh / 2, footTop = floor - tilesHigh * .95, labels = !tall && W >= 1000 && H >= 540;
  const right = labels ? W - edge - o.label - 1.6 * rem : W - edge * .6, free = right - Math.max(o.h1.right, o.role.right) - rem;
  const s = tall ? Math.min(W * .235, (footTop - bar) * .27) : Math.min(H * .222, W * .118, free / 2.5), x = tall ? W / 2 : Math.min(labels ? W * .745 : W * .79, right - 1.25 * s);
  const face = 1.13 * s * Math.cos(TILT), y0 = bar + Math.max(face, .52 * s), y1 = footTop - face - (tall ? 6 : 10);
  const hero = { s, x, top: at(x, y0), span: (y1 - y0) / Math.sin(TILT) / s, board: at(tall ? x : Math.min(x, W - edge * .6 - rowWide / 2), boardY), labels };

  // The statement: one large layer beside the words, or under them.
  const w = o.words, side = W - edge * .5 - w.right, under = .93 * H - w.bottom;
  const why = tall ? { s: Math.min(W * .27, Math.max(26, under / 2.5)), p: at(W * .54, w.bottom + under * .52) } : { s: Math.min(H * .27, side / 2.75), p: at(w.right + side * .5, o.wordsMiddle) };

  // The gate: the line comes from the right, the block grows at the lower left, the five hang above.
  const b = o.blocked, short = !tall && H < 480, copyRight = o.copy?.right ?? 0;
  const from = tall ? edge * .7 : Math.max(b.right, copyRight, short ? o.passed.right : 0) + 1.6 * rem, step = (W - (tall ? edge * .7 : edge) - from) / BROKEN.length;
  const r = tall ? Math.min(step / 2.16, H * .06) : Math.min(H * .135, step / 2.3), redY = tall ? b.bottom + .6 * rem + 1.2 * r : (o.links?.bottom ?? bar) + .5 * rem + 1.25 * r;
  const roof = tall ? redY + 1.35 * r : Math.max(b.bottom, redY + r) + .4 * rem, ground = tall ? o.passed.top - .6 * rem : H - .5 * rem;
  const g = tall ? Math.min(W * .17, (ground - roof) / 3.1) : Math.min(H * .148, W * .092, (H - Math.max(b.bottom, short ? o.passed.bottom : 0) - rem) / 3.6), low = tall ? (roof + ground) / 2 : H - 1.85 * g;
  const gateX = tall ? W * .62 : Math.min(W * .455, short ? W : o.passed.left - 1.15 * g - rem), queue: Vec = tall ? [W * .05, g * .1, -g * .5] : [(W - gateX) / 13.4, H * .002, -g * .3];
  // While the words of the phone layout are there, everything stands a little lower.
  const sink = tall && o.copy ? Math.max(0, o.copy.bottom + rem - (low - 1.5 * g)) : 0;
  const reds = BROKEN.map((_, k) => at(from + step * (k + .5), redY)), far = Math.max(...reds.map((p) => Math.hypot(p[0] - at(gateX, low)[0], p[1] - at(gateX, low)[1])));
  // The top speed of the run, in layers a second, so that even the longest flight can be followed by the eye.
  const gate = { g, r, at: at(gateX, low), queue, rowQ: upright(-.9, .2), block: at(edge + (tall ? 1.5 : 2.1) * g, low, 40), reds, tall, sink, grown: tall ? 1.15 : 1.4, pace: Math.min(12.5, 8600 / far) };

  // Contact: the finished object on black.
  const under2 = H - o.reach.bottom, beside = W - edge * .5 - o.hello.right;
  const c = tall ? Math.min(W * .3, Math.max(30, (under2 - 1.2 * rem) / 2.5)) : Math.min(H * .33, W * .165, (beside - rem) / 2.7);
  const contact = { c, home: tall ? at(W / 2, o.reach.bottom + under2 * .54) : at(Math.min(o.hello.right + beside * .53, W - edge * .9 - 1.36 * c), H * .55) };
  return { W, H, rem, edge, tall, at, hero, why, gate, contact, full: H };
}

const nearFirst = (list: Layer[]) => list.sort((b, a) => { const n = a.b!; return a.p[0] * n[6] + a.p[1] * n[7] + a.p[2] * n[8] - b.p[0] * n[6] - b.p[1] * n[7] - b.p[2] * n[8]; });
const set = (m: Part, p: Vec, q: Vec, s: number, by: Vec) => { m.p = p; m.q = q; m.s = s; m.b = basis(q); m.by = by; };
/** A tapped one comes a little towards the visitor and goes back. */
const dark = (night: number) => mix(.2, .55, night);
const floorShade = (p: Vec, s: number, w: number, d: number, a: number, by: Vec): Patch => ({ p: [p[0] + s * .25, p[1] - s * 1.36, p[2]], x: [s * w, 0, 0], y: [0, s * d * .3, -s * d], tint: [...INK, a], core: 0, by });

export const focus = { at: 3, open: .4 };
/** The tower. `arrive`: 0.72 closed together, 1 at rest. `mine` is the set in use: the lone layer takes the place of its twin when it is the one that will leave. */
export function tower(L: Layout, mine: Layer[], y: number, time: number, still: boolean, arrive: number, night: number): Group & { ship: Part; zs: number[] } {
  const { s, top, span } = L.hero, sway = still ? 0 : Math.sin(time / 3.6), q = lying(TILT, .52 + .1 * sway), b = basis(q), breath = still ? 1 : .975 + .025 * Math.sin(time / 1.9), by = [0, y];
  const weigh = mine.slice(1).map((_, i) => 1 + focus.open * 4.2 * Math.exp(-((i + .5 - focus.at) ** 2) / .8)), room = (span * breath * arrive - TOPS) / weigh.reduce((a, c) => a + c, 0);
  let z = 0;
  const zs = mine.map((m, i) => i ? z -= weigh[i - 1] * room + m.h : 0);
  mine.forEach((m, i) => { const front = m.touch * s * (m.broken ? .34 : .06); m.flat = 0; m.pulse = 0; set(m, add(add(top, along(b, zs[i] * s)), [front * .1, -front * .3, front]), q, s, by); });
  // The words go in one after the other, a bead for each climbs through the holes, and the next word stands on top.
  const clock = still ? .42 : time / 9 % 1; beads.at.length = 0;
  for (const t of board.tiles) {
    const u = (clock * 1.9 - t.word * .055 + 1.9) % 1.9; t.z = still ? 0 : -Math.exp(-(((u - .05) / .035) ** 2)) * board.th! * .5;
    for (const lag of [0, .95]) {
      const k = (u + lag) % 1.9, c = [[-1, -1], [1, -1], [-1, 1], [1, 1]][(t.word * 3 + (lag ? 1 : 0)) % 4]; if (k < .1 || k > 1.15) continue;
      const rise = (k - .1) / 1.05, h = mix(zs[COUNT - 1] - .28, .3, rise);
      beads.at.push([c[0] * PORT, c[1] * PORT, h, .068 * Math.min(1, rise * 14, (1 - rise) * 14)]);
      mine.forEach((m, i) => { if (m.kind === ATTENTION) m.pulse! += Math.exp(-(((zs[i] - h) / .16) ** 2)); });
    }
  }
  for (const m of mine) m.pulse = Math.min(1, m.pulse!);
  set(beads, top, q, s, by); set(board, L.hero.board, lying(.62, 0), 1, by);
  const h = s * .2; ship.w = wide[WORDS.length - 1];
  set(ship, add(top, [0, h * 1.35 + HEIGHT[0] * s + (still ? 0 : 3 * Math.sin(time / .9)), 0]), mul(turn(1, 0, 0, -.12), turn(0, 1, 0, -.16 + .1 * sway)), h, by);
  const list = nearFirst([...mine]), d = dark(night), mid = add(top, along(b, -span * s * .5));
  const patches: Patch[] = [{ p: add(mid, [s * .85, -s * .35, -500]), x: [s * 2.5, 0, 0], y: [0, span * s * 1.05, 0], tint: [...INK, d * 1.5], core: 0, by }];
  for (const t of board.tiles) patches.push({ p: add(board.p, [t.x + 3, t.y * .82 - board.th! * .75, -20]), x: [t.w * 1.3, 0, 0], y: [0, board.th! * 1.1, 0], tint: [...INK, d * 2], core: .2, by });
  above(list);
  for (const m of [board, beads, ship]) m.over = [99, 0, 0, 1];
  return { name: "hero", list: [...list, board, beads, ship], patches, y, r: s, ship, zs };
}

/** Beside the statement. `t` is the scroll in screens from the top of the page, followed softly. `from`: the pose it has in the tower. */
export function statement(L: Layout, t: number, y: number, night: number, still: boolean, carry: Carry, dt: number): Group {
  const { s, p } = L.why, out = L.tall ? 1 : ease(seg(t, .04, .66)), look = still ? 1 : soft(seg(t, .5, 1.04)), split = still ? 1 : soft(seg(t, .84, 1.12));
  const q = blend(mul(upright(.55, .62), turn(0, 0, 1, .5)), mul(upright(-.42, .16), turn(0, 0, 1, -.06)), look);
  const mine = L.tall || still ? { p: add(p, [(1 - ease(seg(t, .1, .7))) * (still ? 0 : L.W * .95), 0, 0]), q, s, by: [0, y] } : (() => {
    const m = lone, up = Math.sin(Math.PI * out);
    return { p: add(lerp3(m.p, p, out), [s * .16 * up, 0, s * 1.1 * up]), q: blend(m.q, q, soft(seg(out, .1, 1))), s: mix(m.s, s, out), by: [0, carry.step(mix(m.by![1], y, out), dt, t > .001 && out < 1)] };
  })();
  set(lone, mine.p, mine.q, mine.s, mine.by);
  lone.hurt = Math.max(lone.hurt, split); lone.over = L.tall || still || out > .9 ? [99, 0, 0, 1] : lone.over;
  const a = dark(night) * 1.2 * out;
  return { name: "why", list: [lone], patches: [{ p: add(lone.p, [s * .45, -s * .4, -300]), x: [s * 1.9, 0, 0], y: [0, s * 1.75, 0], tint: [...INK, a], core: 0, by: mine.by }], y, r: lone.s };
}

/** The gate. `run` counts layers, `words` is how much of the phone's text is still there, `flood` brings the last broken one to the camera. */
export function gateRun(L: Layout, run: number, y: number, words: number, flood: number, full: number, night: number): Group {
  const G = L.gate, by = [0, y + G.sink * words], q0 = G.rowQ, b0 = basis(q0), shut = soft(seg(run, LAND - .5, RUN)), speed = G.queue.map((v) => -v * FLIGHT);
  set(ring, G.at, q0, G.g, by); ring.hurt = 0; ring.over = [99, 0, 0, 1];
  for (const m of layers) {
    // t: 0 as it goes through the ring, FLIGHT when it has arrived. Before the ring it rides in the line, and it leaves the ring at the speed of the line.
    const t = run - m.index, u = clamp(t / FLIGHT), e = soft(u); let p = add(G.at, G.queue, Math.max(0, -t)), q = q0, s = G.g;
    m.flat = 0; m.hurt = 0; m.pulse = 0; m.swell = 0;
    if (m.broken) {
      if (t > 0) { p = glide(G.at, speed, G.reds[m.red], u); p[2] += 240 * Math.sin(Math.PI * u) ** 2; }
      q = blend(q0, mul(turn(0, 0, 1, [-.12, .08, -.06, .12, -.09][m.red]), upright(-.5 - m.red * .04, .28)), e); s = mix(G.g, G.r, e);
      m.hurt = soft(seg(t, -.15, .75)); ring.hurt = Math.max(ring.hurt!, m.hurt * (1 - soft(seg(t, .5, 1.7))));
    } else {
      s = G.g * mix(1, G.grown, shut); m.flat = seg(shut, .2, .8);
      if (t > 0) p = glide(G.at, speed, add(G.block, along(b0, mix((4.5 - m.rank) * (L.tall ? .22 : .33), shut10[m.rank], shut) * s)), u);
    }
    set(m, p, q, s, by);
  }
  const a = dark(night) * 1.7, patches = layers.map((m) => floorShade(m.p, m.s, m.hurt < .5 ? 1.15 : 1.1, m.hurt < .5 ? .75 : .5, a * (m.hurt < .5 ? .5 : .7), by));
  patches.push(floorShade(ring.p, ring.s, 1.5, .7, a, by));
  const last = layers[BROKEN[4]], list = nearFirst([...layers]);
  above(list);
  if (flood > 0) { approach(L, last, flood, full, by[1]); list.splice(list.indexOf(last), 1); list.unshift(last); }
  return { name: "gate", list: [...list, ring], patches, y: by[1], r: G.g };
}

/** One broken layer comes to the lens until its plain red is the ground of the next section. It aims at a part with no hole and no crack. */
const AIM = [-.46, .38], CLEAR = .19;
function approach(L: Layout, m: Layer, f: number, full: number, y: number) {
  const k0 = EYE / (EYE - m.p[2]) * m.s, k1 = Math.hypot(L.W / 2, full - L.H / 2) / CLEAR, e = f * f * (2 - f), k = k0 ** (1 - e) * k1 ** e, go = soft(seg(f, 0, .8));
  const q = blend(m.q, turn(0, 0, 1, .5), go), b = basis(q), spot = (r: Vec, s: number) => add(add([0, 0, 0], [r[0], r[1], r[2]], AIM[0] * s), [r[3], r[4], r[5]], AIM[1] * s);
  const p0 = add(m.p, spot(m.b!, m.s)), c0 = [p0[0] * EYE / (EYE - p0[2]), p0[1] * EYE / (EYE - p0[2])], s = m.s * 5 ** e, z = EYE * (1 - s / k), size = (EYE - z) / EYE;   // it also grows, so that it never comes too close to the lens
  const c = [c0[0] * (1 - go), c0[1] * (1 - go) + y * go];
  set(m, add([c[0] * size, c[1] * size, z], spot(b, s), -1), q, s, m.by!);
  m.hurt = 1 + soft(seg(f, .42, .86)); m.over = [99, 0, 0, 1];
}

/** The ten as one closed object, opened by `open` (1 is one layer of air between each). */
function block(list: Layer[], home: Vec, q: Vec, s: number, open: number, by: Vec) {
  const z = closed(list), b = basis(q);
  list.forEach((m, i) => { m.flat = 1 - clamp(open * 3); set(m, add(home, along(b, (z[i] + (4.5 - i) * open) * s)), q, s, by); });
  const near = nearFirst([...list]); above(near);
  return near;
}
/** Contact: it comes up with the page, closes, and the next word lands on it. */
export function finished(L: Layout, t: number, y: number, time: number, still: boolean, bounce: number): Group {
  const { c, home } = L.contact, spin = .5 + (1 - ease(t)) * .7 + (still ? 0 : .05 * Math.sin(time / 3.6)), q = lying(.96, spin), b = basis(q), by = [0, y], open = .2 * (1 - soft(seg(t, .25, .85))) + .07 * bounce;
  const list = block(ten, home, q, c, open, by), drop = ease(seg(t, .5, 1)), s = c * .27; ship.w = wide[WORDS.length - 1];
  set(ship, add(add(home, along(b, (shut10[0] + HEIGHT[0] + 4.5 * open) * c + s * .22)), [0, (1 - drop) * c * 1.6 + bounce * c * .1, 0]), mul(q, turn(0, 0, 1, -.42)), s, by); ship.over = [99, 0, 0, 1];
  const foot = add(home, along(b, (shut10[9] - 4.5 * open) * c)), a = seg(t, .1, .8);
  return { name: "contact", list: drop > 0 ? [...list, ship] : list, y, r: c, patches: [
    { p: add(foot, [0, -c * .1, 0]), x: [c * (L.tall ? 2 : 2.4), 0, 0], y: [0, c * 1.2, -c * 1.5], tint: [.36, .355, .35, .7 * a], core: 0, by },
    { p: add(foot, [c * .25, -c * .2, 0]), x: [c * 1.85, 0, 0], y: [0, c * 1.02, -c * .9], tint: [0, 0, 0, .96 * a], core: .35, by }] };
}

/* ---------- places the page leaves for a layer. Each is seen straight on, wherever it stands: x and y only move the finished picture ---------- */
const spot = (L: Layout, x: number, y: number) => [x - L.W / 2, y - L.H / 2];
const single = (name: string, L: Layout, m: Layer, x: number, y: number, s: number, q: Vec, hurt: number, shade: number): Group => {
  const by = spot(L, x, y); m.hurt = hurt; m.over = [99, 0, 0, 1]; set(m, [0, 0, 0], q, s, by);
  return { name, list: [m], patches: shade ? [{ p: [s * .12, -s * .9, 0], x: [s * 1.25, 0, 0], y: [0, s * .3, 0], tint: [...INK, shade], core: 0, by }] : [], y, r: s };
};
export const dot = (L: Layout, x: number, y: number, r: number, slid: number, night: number) => single("dot", L, dotLayer, x, y, r * .86, mul(upright(-.42, .2), turn(0, 0, 1, -slid / (r * 2.2))), 1, dark(night));
export const beside = (L: Layout, x: number, y: number, r: number, night: number) => single("trail", L, rollLayer, x, y, r * .8, mul(upright(-.5, .5), turn(0, 0, 1, .1)), 0, dark(night));
export const seam = (L: Layout, x: number, y: number, r: number, slid: number, night: number) => single("seam", L, seamLayer, x, y, r * .86, lying(.92, .5 - slid / (r * 4)), 0, dark(night) * 1.6);

/** The closed stack beside Skills: it turns with the scroll, and is a little open until it has come in. */
export function stack(L: Layout, x: number, y: number, r: number, turned: number, open: number, night: number): Group {
  const s = r * .76, by = spot(L, x, y + s * (.1 + open * 2)), list = block(rest, [0, 0, 0], lying(.9, .5 + turned), s, open, by), a = dark(night) * 2;
  return { name: "rest", list, y, r: s, patches: [{ p: [s * .3, -s * (.95 + open * 3), -s * .4], x: [s * 2, 0, 0], y: [0, s * .8, 0], tint: [...INK, a], core: 0, by }] };
}

/** GuardNet: the layer that moves on leaves its earlier frames standing. `head` counts frames. */
export function frames(L: Layout, box: Box, head: number, count: number, night: number): Group | null {
  const h = box.bottom - box.top, w = box.right - box.left, s = Math.min(h * .4, w / count / 1.9), pitch = (w - 2 * s) / (count - 1), q = upright(-.62, .1), list: Layer[] = [], y = (box.top + box.bottom) / 2, patches: Patch[] = [];
  const put = (i: number, at: number) => { const m = clip[i], by = spot(L, box.left + s + pitch * at, y); m.flat = .55; m.hurt = 0; m.over = [99, 0, 0, 1]; set(m, [0, 0, 0], q, s, by); list.push(m); patches.push({ p: [0, -s * 1.15, 0], x: [s * 1.1, 0, 0], y: [0, s * .2, 0], tint: night > .5 ? [.2, .2, .21, .5] : [...INK, .3], core: 0, by }); };
  const done = Math.min(count - 1, Math.floor(head + 1e-4));
  if (head < count - 1 && head > done) put(count, head);
  for (let i = done; i >= 0; i--) put(i, i);
  return { name: "frames", list, patches, y, r: s };
}

/** The layer under a point, and where on it. For a finger `reach` px more counts. */
export function pick(L: Layout, list: Part[], x: number, y: number, held = -1, reach = 0) {
  let best = Infinity, hit: { m: Layer; x: number; y: number } | null = null;
  for (const m of list as Layer[]) {
    if (!m.studs) continue;
    const b = m.b!, dx = x - L.W / 2 - m.by![0], dy = L.H / 2 - y + m.by![1], more = (m.index === held ? 1.12 : 1.01) + reach / m.s;
    for (const z of [m.h, 0]) {
      const o = add(m.p, along(b, z * m.s)), t = (o[0] * b[6] + o[1] * b[7] + (o[2] - EYE) * b[8]) / (dx * b[6] + dy * b[7] - EYE * b[8]); if (!(t > 0 && t < best)) continue;
      const X = dx * t - o[0], Y = dy * t - o[1], Z = EYE - EYE * t - o[2], u = (X * b[0] + Y * b[1] + Z * b[2]) / m.s, v = (X * b[3] + Y * b[4] + Z * b[5]) / m.s;
      if (Math.abs(u) < more && Math.abs(v) < more) { best = t; hit = { m, x: u, y: v }; }
    }
  }
  return hit;
}
/** Where the middle of a part is on the screen, and its half width there. */
export function screen(L: Layout, m: Part, local: Vec = [0, 0, 0]) {
  const b = m.b!, p = [0, 1, 2].map((i) => m.p[i] + (b[i] * local[0] + b[i + 3] * local[1] + b[i + 6] * local[2]) * m.s), k = EYE / (EYE - p[2]);
  return { x: L.W / 2 + p[0] * k + (m.by?.[0] ?? 0), y: L.H / 2 - p[1] * k + (m.by?.[1] ?? 0), r: m.s * k };
}
