import * as THREE from "three";
import type { StationFactory } from "../types";
import { COLOR, lerp, light, rng, smooth, solid } from "../kit";

const PAGE_W = 5.2, PAGE_H = 7, PX = 124; // canvas pixels per world unit
const LINE_W = 4.2, LINE_H = 0.25, LINE_STEP = 0.33, TOP = 2.2;
const INK = "#3b2a30";

/** Word-shaped bars, so a page reads as text without claiming to say anything. */
function words(x: CanvasRenderingContext2D, left: number, mid: number, width: number, seed: number, ink = INK) {
  const r = rng(seed);
  x.fillStyle = ink;
  for (let at = left; at < left + width - 14;) {
    const w = Math.min(18 + r() * 58, left + width - at);
    x.fillRect(at, mid - 6, w, 12);
    at += w + 11;
  }
}

const seedOf = (page: number, line: number) => page * 100 + line + 1;
const lineY = (line: number) => TOP - line * LINE_STEP;
/** Lines the figure takes on each page. */
const FIGURE = [[11, 18], [3, 9], [8, 15]] as const;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(w * PX); c.height = Math.round(h * PX);
  return { c, x: c.getContext("2d")! };
}
function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function pageTexture(page: number) {
  const { c, x } = canvas(PAGE_W, PAGE_H), r = rng(page + 40);
  x.fillStyle = "#fff6ec"; x.fillRect(0, 0, c.width, c.height);
  const left = ((PAGE_W - LINE_W) / 2) * PX, width = LINE_W * PX;
  x.fillStyle = INK; x.fillRect(left, 46, width * 0.78, 24); x.fillRect(left, 80, width * 0.46, 24);
  const [from, to] = FIGURE[page];
  for (let i = 0; i < 17; i++) {
    if (i >= from && i <= to) continue;
    const last = i === from - 1 || i === 16;
    words(x, left, (PAGE_H / 2 - lineY(i)) * PX, last ? width * 0.6 : width, seedOf(page, i));
  }
  const top = (PAGE_H / 2 - lineY(from) - LINE_STEP / 2 + 0.08) * PX, h = Math.min(to - from + 1, 17 - from) * LINE_STEP * PX - 20;
  x.fillStyle = "#f1dfd2"; x.fillRect(left, top, width, h);
  if (page === 1) { // a small network
    const cols = [3, 5, 5, 2], at = (a: number, b: number) => [left + width * (0.14 + a * 0.24), top + (h * (b + 0.7)) / (cols[a] + 0.4)] as const;
    x.strokeStyle = "#b9737099"; x.lineWidth = 2;
    for (let a = 0; a < 3; a++) for (let b = 0; b < cols[a]; b++) for (let d = 0; d < cols[a + 1]; d++) { x.beginPath(); x.moveTo(...at(a, b)); x.lineTo(...at(a + 1, d)); x.stroke(); }
    for (let a = 0; a < 4; a++) for (let b = 0; b < cols[a]; b++) { x.beginPath(); x.arc(...at(a, b), 11, 0, 7); x.fillStyle = a === 3 ? "#e0140f" : INK; x.fill(); }
  } else if (page === 0) { // two curves
    for (const [k, ink] of [[0.62, INK], [0.86, "#e0140f"]] as const) {
      x.strokeStyle = ink; x.lineWidth = 6; x.beginPath();
      for (let i = 0; i <= 60; i++) x.lineTo(left + 26 + ((width - 52) * i) / 60, top + h * (0.9 - k * (1 - Math.exp(-i / 14))) + Math.sin(i * 1.7 + k) * 3);
      x.stroke();
    }
  } else for (let i = 0; i < 9; i++) { // bars
    const b = h * (0.25 + r() * 0.55);
    x.fillStyle = i === 5 ? "#e0140f" : INK; x.fillRect(left + 30 + (i * (width - 60)) / 9, top + h - 16 - b, (width - 60) / 9 - 14, b);
  }
  return texture(c);
}

const LIFT = 0.012;
const MARKS = [
  { page: 0, line: 2 }, { page: 0, line: 6 }, { page: 0, line: 9 },
  { page: 1, line: 1 }, { page: 1, line: 11 }, { page: 1, line: 14 },
  { page: 2, line: 2 }, { page: 2, line: 5 },
];

export const create: StationFactory = () => {
  const group = new THREE.Group();
  const paperEdge = solid(0xe9d6c8, 0x6b3a30, 0.5);
  const slab = (w: number, h: number, map: THREE.Texture) => {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.94, 0.92, 0.9) }));
    face.position.z = 0.045;
    g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), paperEdge), face);
    group.add(g);
    return g;
  };

  // Rest pose of the fan: x, y, z, rotation y, rotation z.
  const poses = [[-5.1, 0.1, 0.6, 0.34, 0.09], [-1.2, 0.5, -2.2, 0.12, -0.02], [3.1, 2.0, -5.2, -0.1, -0.12]];
  const pages = poses.map((_, i) => slab(PAGE_W, PAGE_H, pageTexture(i)));

  const NOTE_W = 4.9, NOTE_H = 5.5;
  const n = canvas(NOTE_W, NOTE_H);
  n.x.fillStyle = "#fff6ec"; n.x.fillRect(0, 0, n.c.width, n.c.height);
  n.x.fillStyle = "#e0140f"; n.x.fillRect(42, 44, 230, 26);
  n.x.fillStyle = "#e4cfc2"; for (let i = 0; i < MARKS.length; i++) n.x.fillRect(42, (1.32 + i * 0.5) * PX, n.c.width - 84, 3);
  const note = slab(NOTE_W, NOTE_H, texture(n.c));

  // Each strip carries the same words as the line it covers, so it seems to lift the text off the page.
  const strips = MARKS.map(({ page, line }) => {
    const { c, x } = canvas(LINE_W, LINE_H);
    x.fillStyle = "#ffb340"; x.fillRect(0, 0, c.width, c.height);
    words(x, 0, c.height / 2, c.width, seedOf(page, line), "#4a1408");
    const map = texture(c);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(LINE_W, LINE_H), new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide }));
    mesh.matrixAutoUpdate = false;
    group.add(mesh);
    return { mesh, map };
  });
  // The reading head: a thin bright bar at the leading edge of the current highlight.
  const heads = strips.map(() => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), light(COLOR.amber, 2)); m.matrixAutoUpdate = false; group.add(m); return m; });

  const from = new THREE.Matrix4(), to = new THREE.Matrix4(), local = new THREE.Matrix4();
  const pa = new THREE.Vector3(), pb = new THREE.Vector3(), sa = new THREE.Vector3(), sb = new THREE.Vector3();
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), arc = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);

  return {
    group,
    update(p, t) {
      const open = smooth(0, 0.28, p), leave = smooth(0.74, 1, p);
      pages.forEach((g, i) => {
        const [x, y, z, ry, rz] = poses[i], k = 0.25 + 0.75 * open;
        g.position.set(x * k - leave * (3 - i), y + Math.sin(t * 0.5 + i * 1.9) * 0.1 + leave * (i + 1) * 1.4, z * k);
        g.rotation.set(Math.sin(t * 0.37 + i) * 0.015, ry * k, rz * k);
        g.updateMatrix();
      });
      note.position.set(lerp(8.5, 4.6, open), -2.3 + Math.sin(t * 0.45 + 4) * 0.07, 2.6);
      note.rotation.set(-0.05, lerp(-1.1, -0.3, open), 0.02);
      note.updateMatrix();

      strips.forEach(({ mesh, map }, i) => {
        const { page, line } = MARKS[i];
        const sweep = smooth(0.2 + i * 0.024, 0.27 + i * 0.026, p), fly = smooth(0.4 + i * 0.012, 0.5 + i * 0.0135, p);
        local.makeTranslation(0, lineY(line), 0.045 + LIFT);
        from.multiplyMatrices(pages[page].matrix, local).decompose(pa, qa, sa);
        local.makeTranslation(0, NOTE_H / 2 - 1.16 - i * 0.5, 0.045 + LIFT * 2);
        to.multiplyMatrices(note.matrix, local).decompose(pb, qb, sb);
        const bow = Math.sin(fly * Math.PI);
        pa.lerp(pb, fly); pa.y += bow * 1.6; pa.z += bow * 2.6;
        qa.slerp(qb, fly).multiply(arc.setFromAxisAngle(X, bow * 0.7));
        mesh.visible = sweep > 0.002;
        map.repeat.x = Math.max(sweep, 0.002);
        // Grow from the left edge while the texture is revealed rather than stretched.
        mesh.matrix.compose(pa, qa, sa.set(1, 1, 1)).multiply(local.makeTranslation((-LINE_W * (1 - sweep)) / 2, 0, 0)).multiply(local.makeScale(Math.max(sweep, 0.002), 1, 1));
        const head = heads[i];
        head.visible = sweep > 0.01 && sweep < 0.99;
        head.matrix.copy(from).multiply(local.makeTranslation(LINE_W * (sweep - 0.5), 0, 0.03));
      });
    },
  };
};
