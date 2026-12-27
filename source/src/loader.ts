import "./styles/loader.css";
import { createFlat, createIris, type Iris } from "./iris";

const root = document.documentElement;
// START_BY, LONGEST and GIVE_UP count from the moment the page was asked for. The turn starts by START_BY or is left out; after LONGEST
// the page opens as soon as the turn is over, whatever is still missing. GIVE_UP is when loader.css hides a loader no script has taken over.
// The picture of the ring turns for TURN. A slow frame counts as FRAME at most, so the opening never jumps ahead. A device that is slow all
// the time (SLOW frames over 60 ms) gets the light version of the zoom, at its real speed.
const START_BY = 3000, LONGEST = 4500, GIVE_UP = 6500, TURN = 1900, LIVE = 900, OPEN = 1700, FRAME = 34, SLOW = 3, FAR = 0.62, SPIN = 0.6;
// The film fades into the live drawing for its last FADE. The live drawing runs unseen for WARM before that, and the page is behind it for REST before it opens.
const FADE = 120, WARM = 200, REST = 120, OWN = 900;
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

  // The blades, drawn live: they take over when the picture ends.
  let iris: Iris | null = null, drawn = false, flat = false, missing = false, slow = 0;
  const ring = new Image();
  ring.src = "./loader/ring.webp";
  ring.decode().then(() => { if (flat) return; iris = createIris(loader.querySelector("canvas")!, ring); iris?.draw(0); }).catch(() => {}).then(() => { drawn = true; });
  // The whole picture is here before it is shown, or it would stop and wait for the rest. A new address each time plays it from its first frame.
  let film: Promise<Blob> | undefined, picture: HTMLImageElement | undefined, address = "";
  const load = async () => {
    const file = await (film ??= fetch("./loader/iris.avif").then((r) => r.ok ? r.blob() : Promise.reject()));
    URL.revokeObjectURL(address);
    const next = new Image(1080, 1080);
    next.alt = ""; next.src = address = URL.createObjectURL(file);
    await next.decode();
    picture = next;
  };
  load().catch(() => { missing = true; });

  let ready = false;
  const scene = new Promise((done) => document.addEventListener("sceneready", done, { once: true }));
  Promise.all([scene, document.fonts.ready, saving ? null : Promise.race([scene.then(() => prepare(loader)), after(TURN + 700)])]).then(() => { ready = true; });

  let stage: "load" | "turn" | "live" | "open" = "load", began = 0, last = 0, angle = 0, speed = 0, own = 0, t = 0, least = 0, placed = 0, parts: HTMLElement[] = [];
  const to = (next: typeof stage, now: number) => { stage = next; began = now; };
  // Every part of the opening screen grows from the middle of the screen, so they move as one picture.
  const aim = () => {
    for (const el of parts) el.style.transform = "";
    for (const el of parts) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`; }
  };
  // Late, refused or taken away: the same zoom is done without WebGL. There is no path that only fades.
  const ensure = () => { if (iris && (flat || (!iris.lost() && slow < SLOW))) return iris; iris?.free(); flat = true; loader.classList.add("flat"); return iris = createFlat(loader); };
  const live = (now: number, wait: number) => { least = wait; ensure(); loader.classList.add("live"); to("live", now); };
  // Everything the opening needs, done while the blades are still closed.
  const place = (now: number) => {
    placed = now;
    parts = [...document.querySelectorAll<HTMLElement>("#scene, .hero > *")];
    for (const el of parts) el.style.willChange = "transform";
    aim();
    loader.classList.add("clear");
  };
  // A hidden tab stops the clock but not the picture: on return the turn starts again.
  const back = () => { if (document.hidden || stage !== "turn") return; stage = "load"; picture = undefined; load().catch(() => {}); };
  document.addEventListener("visibilitychange", back);
  addEventListener("resize", aim);

  const end = () => {
    document.removeEventListener("visibilitychange", back);
    removeEventListener("resize", aim);
    for (const el of parts) el.style.transform = el.style.transformOrigin = el.style.willChange = "";
    delete root.dataset.loading;
    loader.remove();
    release();
    announce();
    iris?.free();
    URL.revokeObjectURL(address);
  };
  const step = (now: number) => {
    const real = last ? now - last : 0, dt = Math.min(slow < SLOW ? FRAME : 200, real); last = now;
    if (stage === "load") {
      const late = missing || performance.now() > START_BY; // a browser too old for the picture does not wait for it
      if (drawn && picture) { loader.querySelector(".film img")!.replaceWith(picture); loader.classList.add("turn"); to("turn", now); }
      else if (late && (drawn || performance.now() > LONGEST)) { loader.classList.add("still"); live(now, LIVE); }
    }
    const warm = stage === "turn" && now - began >= TURN - FADE - WARM;
    if ((warm || stage === "live" || stage === "open") && real > 60) slow++;
    if (!placed && (warm || stage === "live") && (ready || performance.now() > LONGEST)) place(now);
    if (stage === "turn" && now - began >= TURN - FADE) live(now, FADE);
    if (stage === "live" && now - began >= least && placed && now - placed >= REST) {
      to("open", now);
      root.dataset.loading = "open";
      try { sessionStorage.opened = "1"; } catch { /* private mode: it plays again next time */ }
      announce();
    }
    if (stage === "open") t = Math.min(1, t + dt / OPEN);
    if (t === 1) return end();
    if (warm || stage === "live" || stage === "open") {
      // The blades keep turning from the last frame of the picture until the camera is through, so nothing stands still in between.
      if (stage !== "turn") speed += (SPIN - speed) * (1 - Math.exp(-dt / 300));
      angle += speed * dt / 1000;
      // It starts as soft as the film and gets its full detail as the camera comes closer.
      if (stage !== "turn") own = Math.min(1, own + dt / OWN);
      const open = ensure().draw(t, angle, own * own * (3 - 2 * own));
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
