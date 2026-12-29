import "./styles/loader.css";
import { sharpness } from "./sharp";
import { createFlat, createOpening, type Opening } from "./opening";

const root = document.documentElement;
// LONGEST and GIVE_UP count from the moment the page was asked for. The light runs round the object from the first moment, once at least, and on until the page is ready;
// that means words, pictures and every 3D scene drawn once, so nothing is left to load or build while somebody scrolls. After LONGEST it opens whatever is still missing. GIVE_UP is when loader.css hides a loader no script has taken over.
// One lap takes LAP and the way in OPEN, counted in frames that were really drawn: a slow frame counts as FRAME at most, so a slow phone takes
// longer and never skips a part. A device that is slow all the time (SLOW frames over 60 ms, close together) gets the light version, at its real speed.
const LONGEST = 12000, GIVE_UP = 6500, LAP = 1100, OPEN = 2400, FRAME = 34, SLOW = 3, FAR = 0.46;
// The page is behind the closed object for REST before it opens, and for CHECK frames, to see if the device is fast enough.
const REST = 120, CHECK = 5;
let announce = () => {};
/** Resolves when the opening starts to show: at once if there is no loader. */
export const opened = new Promise<void>((done) => { announce = done; });
export const waiting = () => root.dataset.loading === "wait";
const after = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** The large pictures of real products: fetched and unpacked early, so the page does not stop when they come into view. */
function prepare(over?: HTMLElement) {
  const pictures = document.querySelectorAll<HTMLImageElement>(".shipped .screen img, .reader .crop:first-child img, .reader .glass img");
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

/** Until the loader ends, the page under it stays at the top and takes no input. The scroll bar stays, so nothing shifts. Gives the way to end it. */
function hold() {
  const parts = ([...document.body.children] as HTMLElement[]).filter((el) => !el.inert && !el.matches(".loader")), on = new AbortController();
  const keys = [" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"], top = () => { if (scrollY) scrollTo({ top: 0, behavior: "instant" }); };
  for (const el of parts) el.inert = true;
  for (const type of ["wheel", "touchmove", "keydown", "pointerdown", "pointermove", "click"]) addEventListener(type, (e) => {
    const k = e as KeyboardEvent; // or any of the others, which have the same modifier keys
    if (k.ctrlKey || k.metaKey || k.altKey) return;
    e.stopImmediatePropagation();
    if (e.cancelable && (type === "wheel" || type === "touchmove" || keys.includes(k.key))) e.preventDefault();
  }, { capture: true, passive: false, signal: on.signal });
  addEventListener("scroll", top, { signal: on.signal });
  history.scrollRestoration = "manual";
  top();
  return () => { on.abort(); for (const el of parts) el.inert = false; history.scrollRestoration = "auto"; };
}

/** `data-loading` is set in the head of index.html, before the first paint. Once the light moves, it plays to the end. */
export function initLoader() {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!waiting()) { announce(); if (!saving) addEventListener("load", () => setTimeout(() => prepare(), 600)); return; }
  const loader = document.querySelector<HTMLElement>(".loader")!;
  if (performance.now() > GIVE_UP) { delete root.dataset.loading; loader.remove(); return announce(); }
  const release = hold();
  loader.classList.add("held");

  let ready = false;
  const scene = new Promise((done) => document.addEventListener("sceneready", done, { once: true }));
  Promise.all([scene, document.fonts.ready, saving ? null : prepare(loader)]).then(() => { ready = true; });

  let view: Opening | null = null, flat = false, slow = 0, sharp = sharpness(), stage: "load" | "turn" | "open" = "load", last = 0, laps = 0, t = 0, placed = 0, seen = 0, near = 0, shown = false, parts: HTMLElement[] = [];
  // Every part of the opening screen grows from the middle of the screen, so they move as one picture.
  const aim = () => {
    for (const el of parts) el.style.transform = "";
    for (const el of parts) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`; }
  };
  // Refused, taken away or too slow: the same zoom is done with a picture. There is no path that only fades. On the way in only a lost canvas changes it, because a change would show.
  const ensure = () => {
    if (view && (flat || (!view.lost() && (slow < SLOW || stage === "open")))) return view;
    if (!view) view = createOpening(loader.querySelector("canvas")!);
    else { if (view.lost()) loader.querySelector("canvas")!.remove(); view.free(); view = null; } // a lost canvas may show white
    if (!view) { flat = true; loader.classList.add("flat"); view = createFlat(loader); }
    return view;
  };
  // Everything the opening needs, done while the object is still closed.
  const place = (now: number) => {
    placed = now;
    parts = [...document.querySelectorAll<HTMLElement>("#scene, .hero > *")];
    for (const el of parts) el.style.willChange = "transform";
    aim();
    loader.classList.add("clear");
  };
  addEventListener("resize", aim);

  const end = () => {
    removeEventListener("resize", aim);
    for (const el of parts) el.style.transform = el.style.transformOrigin = el.style.willChange = "";
    delete root.dataset.loading;
    loader.remove();
    release();
    announce();
    view?.free();
  };
  const step = (now: number) => {
    const real = last ? now - last : 0, dt = Math.min(flat ? 350 : FRAME, real); last = now;
    if (stage === "load") {
      // The first frame shows the picture, the second starts the live one in the same place.
      if (real) { ensure().turn(0); stage = "turn"; loader.classList.add("turn"); }
      return void requestAnimationFrame(safe);
    }
    // Building the page and drawing its scenes for the first time makes slow frames on any device. Only those after that say something about the device.
    slow = !ready ? 0 : real > 60 ? slow + 1 : Math.max(0, slow - 0.2);
    // The scenes have been timed by now: the way in is drawn as sharp as they are.
    if (ready && !placed) sharp = sharpness();
    laps += dt / LAP;
    if (stage === "turn") {
      ensure().turn(laps, sharp);
      // Not before the canvas has covered the picture.
      if ((ready || performance.now() > LONGEST) && !placed && laps > 0.4) place(now);
      if (placed) seen++;
      if (laps >= 1 && placed && now - placed >= REST && seen >= CHECK) {
        stage = "open";
        loader.classList.add("live");
        root.dataset.loading = "open";
        try { sessionStorage.opened = "1"; } catch { /* private mode: it plays again next time */ }
      }
    }
    if (stage === "open") {
      t = Math.min(1, t + dt / OPEN);
      // The page starts to draw just before it can be seen.
      if (!shown && t > 0.08) { shown = true; announce(); }
      if (t === 1) return end();
      // The opening screen always reaches past the opening, or the edge of the 3D picture would show in it. It slows down to a stop at its own size.
      near = Math.max(near, Math.min(1, ensure().draw(t, laps, sharp) * 1.03 / (Math.min(innerWidth, innerHeight) / 2 - 2)));
      for (const el of parts) el.style.transform = `scale(${1 - (1 - FAR) * (1 - near) ** 2})`;
    }
    requestAnimationFrame(safe);
  };
  // Whatever goes wrong, the page is given back.
  const safe = (now: number) => { try { step(now); } catch (e) { end(); throw e; } };
  requestAnimationFrame(safe);
}
