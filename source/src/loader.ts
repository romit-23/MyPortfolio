import "./styles/loader.css";
import { createFlat, createIris, type Iris } from "./iris";

const root = document.documentElement;
// START_BY, LONGEST and GIVE_UP count from the moment the page was asked for. The ring starts to turn when the page is ready, or at START_BY;
// after LONGEST the page opens as soon as the turn is over, whatever is still missing. GIVE_UP is when loader.css hides a loader no script has taken over.
// The turn takes TURN and the opening OPEN, counted in frames that were really drawn: a slow frame counts as FRAME at most, so a slow phone takes
// longer and never skips a part. A device that is slow all the time (SLOW frames over 60 ms, close together) gets the light version, at its real speed.
const START_BY = 3000, LONGEST = 4500, GIVE_UP = 6500, TURN = 1900, OPEN = 1700, FRAME = 34, SLOW = 3, FAR = 0.62, SPIN = 0.6;
// The page is behind the closed blades for REST before they open. The large pictures may hold up the start for PICTURES at most.
const REST = 120, PICTURES = 900;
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

/** `data-loading` is set in the head of index.html, before the first paint. Once the ring moves, it plays to the end. */
export function initLoader() {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!waiting()) { announce(); if (!saving) addEventListener("load", () => setTimeout(() => prepare(), 600)); return; }
  const loader = document.querySelector<HTMLElement>(".loader")!;
  if (performance.now() > GIVE_UP) { delete root.dataset.loading; loader.remove(); return announce(); }
  const release = hold();
  loader.classList.add("held");

  let iris: Iris | null = null, drawn = false, flat = false, slow = 0;
  const ring = new Image();
  ring.src = "./loader/ring.webp";
  ring.decode().then(() => { if (flat) return; iris = createIris(loader.querySelector("canvas")!, ring); iris?.turn(0); }).catch(() => {}).then(() => { drawn = true; });

  let ready = false;
  const scene = new Promise((done) => document.addEventListener("sceneready", done, { once: true }));
  Promise.all([scene, document.fonts.ready, saving ? null : Promise.race([scene.then(() => prepare(loader)), scene.then(() => after(PICTURES))])]).then(() => { ready = true; });

  let stage: "load" | "turn" | "live" | "open" = "load", last = 0, angle = 0, speed = 0, turned = 0, t = 0, placed = 0, parts: HTMLElement[] = [];
  // Every part of the opening screen grows from the middle of the screen, so they move as one picture.
  const aim = () => {
    for (const el of parts) el.style.transform = "";
    for (const el of parts) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`; }
  };
  // Late, refused or taken away: the same zoom is done without WebGL. There is no path that only fades.
  const ensure = () => { if (iris && (flat || (!iris.lost() && slow < SLOW))) return iris; iris?.free(); flat = true; loader.classList.add("flat"); return iris = createFlat(loader); };
  // Everything the opening needs, done while the blades are still closed.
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
    iris?.free();
  };
  const step = (now: number) => {
    const real = last ? now - last : 0, dt = Math.min(flat ? 200 : FRAME, real); last = now;
    // Nothing starts while the page is still being built: that work would make the ring stutter.
    if (stage === "load" && (drawn ? ready || performance.now() > START_BY : performance.now() > LONGEST)) { stage = "turn"; loader.classList.add("turn"); }
    else if (stage !== "load") slow = real > 60 ? slow + 1 : Math.max(0, slow - 0.2);
    if (stage === "turn") {
      turned = Math.min(1, turned + dt / TURN);
      ensure().turn(turned);
      if (turned === 1) { stage = "live"; loader.classList.add("live"); }
    } else if (stage === "live" && placed && now - placed >= REST) {
      stage = "open";
      root.dataset.loading = "open";
      try { sessionStorage.opened = "1"; } catch { /* private mode: it plays again next time */ }
      announce();
    }
    if (!placed && stage !== "load" && (ready || performance.now() > LONGEST)) place(now);
    if (stage === "open") t = Math.min(1, t + dt / OPEN);
    if (t === 1) return end();
    if (stage === "live" || stage === "open") {
      // The blades turn from the end of the ring's turn until the camera is through, so nothing stands still in between.
      speed += (SPIN - speed) * (1 - Math.exp(-dt / 300));
      angle += speed * dt / 1000;
      const open = ensure().draw(t, angle);
      // Never smaller than the opening, or the edge of the 3D picture would show in it.
      const scale = `scale(${Math.min(1, Math.max(FAR, open * 1.05 / (Math.min(innerWidth, innerHeight) / 2 - 2)))})`;
      for (const el of parts) el.style.transform = scale;
    }
    requestAnimationFrame(safe);
  };
  // Whatever goes wrong, the page is given back.
  const safe = (now: number) => { try { step(now); } catch (e) { end(); throw e; } };
  requestAnimationFrame(safe);
}
