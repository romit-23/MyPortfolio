import "./styles/loader.css";
import { createIris, type Iris } from "./iris";

const root = document.documentElement;
// Times count from the moment the page was asked for. GIVE_UP is when loader.css hides the loader by itself.
// The picture of the ring turns for TURN.
const TURN = 1900, LONGEST = 4500, GIVE_UP = 6500, OPEN = 1500, QUICK = 450, FAR = 0.62;
let announce = () => {};
/** Resolves when the opening starts to show: at once if there is no loader. */
export const opened = new Promise<void>((done) => { announce = done; });
export const waiting = () => root.dataset.loading === "wait";
const after = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The two large pictures of real products: fetched and unpacked early, so the page does not stop when they come into view. */
function prepare(over?: HTMLElement) {
  const pictures = document.querySelectorAll<HTMLImageElement>(".shipped .screen img, .reader .crop:first-child img");
  return Promise.all([...pictures].map(async (img) => {
    img.loading = "eager";
    await img.decode().catch(() => {});
    if (over) await paint(img, over);
  }));
}
/** The first time a large picture is painted, the graphics chip stops for a moment. Do that now, unseen, in the size it has on the page. */
function paint(img: HTMLImageElement, over: HTMLElement) {
  const copy = new Image(img.offsetWidth, img.offsetHeight);
  copy.src = img.currentSrc || img.src; copy.alt = ""; copy.className = "early"; copy.style.cssText = `width:${img.offsetWidth}px;height:${img.offsetHeight}px`;
  over.append(copy);
  return after(120);
}

/** `data-loading` is set in the head of index.html, before the first paint. */
export function initLoader() {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!waiting()) { announce(); if (!saving) addEventListener("load", () => setTimeout(() => prepare(), 600)); return; }
  const loader = document.querySelector<HTMLElement>(".loader")!, turn = loader.querySelector("img")!;
  const started = performance.now();
  if (started > GIVE_UP) { delete root.dataset.loading; loader.remove(); return announce(); }
  let iris: Iris | null = null;
  const ring = new Image();
  ring.src = "./loader/ring.webp";
  const ready = ring.decode().then(() => { iris = createIris(loader.querySelector("canvas")!, ring); iris?.draw(0); }).catch(() => {});
  // A browser that cannot show the picture gets the ring standing still, drawn live.
  const turned = new Promise<number>((done) => {
    const still = () => { ready.then(() => { if (waiting() && iris) loader.classList.add("still"); }); done(700); };
    if (turn.complete) turn.naturalWidth ? done(TURN) : still();
    else { turn.onload = () => done(TURN); turn.onerror = still; }
  }).then(after);
  const scene = new Promise((done) => document.addEventListener("sceneready", done, { once: true }));
  // The iris always finishes turning. The pictures use that time, but the page never waits long for them or for a slow connection.
  const pictures = saving ? null : Promise.race([scene.then(() => prepare(loader)), after(TURN + 700)]);
  Promise.race([Promise.all([scene, document.fonts.ready, turned, ready, pictures]), after(Math.max(0, LONGEST - started))]).then(() => open(OPEN));
  const skip = () => open(QUICK), signs = ["pointerdown", "keydown", "wheel", "touchmove", "scroll"];
  signs.forEach((s) => addEventListener(s, skip, { passive: true }));

  function open(time: number) {
    if (!waiting()) return;
    signs.forEach((s) => removeEventListener(s, skip));
    root.dataset.loading = "open";
    try { sessionStorage.opened = "1"; } catch { /* private mode: it plays again next time */ }
    announce();
    fly(loader, iris, time);
  }
}

/** The blades open and the camera goes through; behind them the opening screen grows to its real size. */
function fly(loader: HTMLElement, iris: Iris | null, time: number) {
  const parts = [...document.querySelectorAll<HTMLElement>("#scene, .hero > *")];
  // Every part grows from the middle of the screen, so they move as one picture.
  for (const el of parts) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`; }
  loader.classList.toggle("plain", !iris);
  const start = performance.now(), edge = Math.min(innerWidth, innerHeight) / 2 - 2;
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / time));
    if (t === 1) {
      for (const el of parts) el.style.transform = el.style.transformOrigin = "";
      delete root.dataset.loading;
      loader.remove();
      iris?.free();
      return;
    }
    if (iris) {
      // Never smaller than the opening, or the edge of the 3D picture would show in it.
      const scale = `scale(${Math.min(1, Math.max(FAR, iris.draw(t) * 1.05 / edge))})`;
      for (const el of parts) el.style.transform = scale;
    } else loader.style.opacity = `${1 - t}`;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
