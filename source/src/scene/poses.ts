import { Quaternion, Vector3 } from "three";
import type { Arch, View } from "./render";

export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Place in the queue of the five broken ones. The other ten are whole. */
export const BROKEN = [2, 5, 7, 11, 13];
export const TOTAL = 15;
/** Gate time at which every ball has reached its place, with a stop for each broken one. */
const STOP = 0.7;
export const RUN = 17.2 + BROKEN.length * STOP;

type Spots = [number, number][];
const wide = {
  // Hero heights: 0 is under the navigation bar, 1 the top of the headline, 2 the bottom of the screen.
  hero: { r: [0.118, 0.0525], at: [
    [0.33, 0.42], [0.478, 0.66], [0.592, 0.37], [0.705, 0.62], [0.822, 0.36], [0.945, 0.52], [0.775, 1.12], [0.888, 1.02], [1.0, 1.2],
    [0.838, 1.5], [0.95, 1.54], [0.785, 1.82], [0.885, 1.94], [1.005, 1.88], [0.81, 2.22],
  ] as Spots, lamp: [0.72, 0.8], wide: 0.42 },
  contact: { r: [0.094, 0.052], at: [
    [0.63, 0.84], [0.735, 0.74], [0.765, 0.89], [0.8, 0.57], [0.87, 0.76], [0.932, 0.6], [0.92, 0.875], [0.695, 0.55], [0.9, 0.4], [0.785, 0.34],
  ] as Spots },
  gate: { r: [0.079, 0.0355], stop: [0.44, 0.578], angle: 0.4 },
};
// A phone held sideways: words above, the gate run in the lower half.
const short = { ...wide, gate: { r: [0.052, 0.0355], stop: [0.44, 0.72], angle: 0.4 } };
const tall = {
  hero: { r: [0.068, 0.14], at: [
    [0.2, 0.17], [0.56, 0.14], [0.93, 0.2], [0.38, 0.3], [0.74, 0.33], [0.03, 0.35], [0.2, 0.47], [0.55, 0.48], [1.0, 0.47],
    [0.8, 0.6], [0.37, 0.62], [0.02, 0.64], [0.6, 0.76], [0.2, 0.79], [0.98, 0.77],
  ] as Spots, lamp: [0.5, 0.55], wide: 0.75 },
  contact: { r: [0.042, 0.09], at: [
    [0.16, 0.9], [0.4, 0.93], [0.28, 0.8], [0.52, 0.83], [0.64, 0.94], [0.76, 0.82], [0.88, 0.92], [0.44, 0.72], [0.68, 0.72], [0.88, 0.73],
  ] as Spots },
  gate: { r: [0.034, 0.072], stop: [0.37, 0.522], angle: 1.12 },
};

export type Layout = ReturnType<typeof layout>;
/** `line` is where the headline starts: the balls always lie above or beside it. `words` is where the statement ends, `foot` the room under the contact links. */
export function layout(view: View, w: number, h: number, line: number, words: number, foot: number) {
  const set = w / h < 0.95 ? tall : h < 480 ? short : wide;
  const size = ([byHeight, byWidth]: number[]) => Math.min(byHeight * h, byWidth * w);
  const rest = (r: number, at: Spots) => {
    view.frame(r, 0);
    const p = at.map(([x, y]) => view.ground(x * w, y * h));
    for (let n = 0; n < 60; n++) for (let i = 0; i < p.length; i++) for (let j = 0; j < i; j++) {
      const d = p[i].clone().sub(p[j]), gap = 2.12 - d.length();
      if (gap > 0) { d.setLength(gap / 2); p[i].add(d); p[j].sub(d); }
    }
    return { radius: r, p, span: w / r };
  };
  const NAV = 4.75 * parseFloat(getComputedStyle(document.documentElement).fontSize);
  const band = line - NAV, fall = (y: number) => (y < 1 ? NAV + y * band : line + (y - 1) * (h - line)) / h;
  const heroR = Math.min(size(set.hero.r), band * (set === tall ? 0.16 : 0.34));
  const hero = rest(heroR, set.hero.at.map(([x, y]) => [x, fall(y)]));
  const heroLamp = { pool: view.ground(set.hero.lamp[0] * w, fall(set.hero.lamp[1]) * h), wide: (set.hero.wide * w) / heroR };
  // One broken ball beside the statement (under it on tall screens).
  const room = h - words, whyR = set === tall ? Math.min(0.15 * h, 0.3 * w, room * 0.4) : Math.min(0.31 * h, 0.15 * w), whyAt: [number, number] = set === tall ? [0.62, (words + room * 0.5) / h] : [0.815, 0.53];
  const beside = rest(whyR, [whyAt]), why = { ...beside, away: (1 - whyAt[0]) * beside.span + 2.5, pool: beside.p[0], wide: (0.3 * Math.max(w, h)) / whyR };
  // On tall screens the ten lie under the links, however little room that leaves.
  const low = set === tall, contactR = low ? Math.min(size(set.contact.r), foot / 6.2) : size(set.contact.r), first = (h - foot + contactR * 1.35) / h;
  const contact = rest(contactR, low ? set.contact.at.map(([x, y]) => [x, first <= 0.72 ? y : first + ((y - 0.72) / 0.22) * Math.max(0, 0.95 - first)]) : set.contact.at);
  const radius = size(set.gate.r), angle = set.gate.angle;
  view.frame(radius, 0);
  const stop = view.ground(set.gate.stop[0] * w, set.gate.stop[1] * h);
  const dir = new Vector3(Math.cos(angle), 0, -Math.sin(angle)), side = new Vector3(Math.sin(angle), 0, Math.cos(angle));
  const at = (along: number, across: number) => stop.clone().addScaledVector(dir, along).addScaledVector(side, across);
  const arch: Arch = { x: stop.x + dir.x * 1.6, z: stop.z + dir.z * 1.6, angle };
  // Tall screens are too narrow to line the broken ones up beside the queue, so they get a row of their own.
  const shelf = set === tall ? view.ground(0.5 * w, (h < 600 ? 0.625 : 0.655) * h) : null;
  let good = 0;
  const lane = Array.from({ length: TOTAL }, (_, i) => {
    const k = BROKEN.indexOf(i);
    if (k >= 0 && shelf) return { slot: shelf.clone().add(new Vector3((k - 2) * 2.2 + 0.1, 0, 0)), via: at(0.6, 6) };
    if (k >= 0) return { slot: at(-0.8 - (4 - k) * 2.2, 2.7), via: at(-0.2, 2.9) };
    const j = good++, row = j % 2 ? 1.17 : -1.17;
    return { slot: at(5 + (4 - (j >> 1)) * 2.3, row), via: at(3.4, row * 0.9) };
  });
  // Top of the arch on tall screens, where the words stand above it.
  const roof = set === tall ? set.gate.stop[1] * h - radius * 3.7 : h;
  return { hero: { ...hero, ...heroLamp }, why, contact, gate: { tall: set === tall, roof, pool: view.ground(0.5 * w, 0.55 * h), wide: ((set === tall ? 0.85 : 0.5) * w) / radius, radius, stop, arch, lane, at } };
}

const bezier = (a: Vector3, b: Vector3, c: Vector3, t: number) =>
  a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);

/** The line stands still while a broken ball is caught. Gives the line's own time, and how far ball i is through its catch. */
export function clock(time: number) {
  const caught = BROKEN.map((i, k) => clamp((time - i - k * STOP) / STOP));
  return { u: time - caught.reduce((a, b) => a + b, 0) * STOP, caught };
}

/** Where ball i is at gate time u. One unit of time brings one more ball to the gate. */
export function onLane(g: Layout["gate"], i: number, u: number, caught = 0) {
  const n = Math.floor(u), f = u - n, e = n + lerp(f, f * f * (3 - 2 * f), 0.75) - i;
  if (caught > 0 && caught < 1) return g.at(0.34 * Math.sin(caught * 13) * (1 - caught) ** 2, 0);
  if (e <= 0) return g.at(e * 3, 0);
  const { slot, via } = g.lane[i];
  if (BROKEN.includes(i)) return bezier(g.stop, via, slot, 1 - (1 - clamp(e / 1.1)) ** 2.7);
  const t = clamp(e / 2.2);
  return bezier(g.stop, via, slot, t * (1.6 - 0.6 * t));
}

const UP_Z = new Vector3(0, 0, 1);
/** Damage turned to the camera, a little differently on each ball. */
export const facing = Array.from({ length: TOTAL }, (_, i) =>
  new Quaternion().setFromUnitVectors(UP_Z, new Vector3(Math.sin(i * 2.4) * 0.38 - 0.12, 0.5 + Math.cos(i * 1.7) * 0.16, 0.8).normalize())
    .multiply(new Quaternion().setFromAxisAngle(UP_Z, i * 1.9)));

/** Orientation after rolling, without slipping, by (x, z) away from where the ball faced the camera. */
export function roll(i: number, x: number, z: number) {
  const d = Math.hypot(x, z), q = facing[i].clone();
  return d < 1e-5 ? q : q.premultiply(new Quaternion().setFromAxisAngle(new Vector3(z / d, 0, -x / d), d));
}
