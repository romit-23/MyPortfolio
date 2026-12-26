import "@fontsource-variable/archivo/wdth.css";
import "./style.css";
import { clamp01 } from "./world/kit";
import type { StationFactory } from "./world/types";

const root = document.documentElement;
const canvas = document.querySelector<HTMLCanvasElement>("#world")!;
const stops = [...document.querySelectorAll<HTMLElement>(".stop")];
const links = [...document.querySelectorAll<HTMLAnchorElement>("nav.stops a")];
const menu = [...document.querySelectorAll<HTMLAnchorElement>('#menu a[href^="#"]')];
const experience = document.querySelector<HTMLElement>("#experience")!;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Everything stays readable without the scene. */
const goStatic = () => {
  if ("static" in root.dataset) return;
  root.dataset.static = ""; delete root.dataset.flying; canvas.hidden = true;
  for (const s of stops) {
    const img = Object.assign(new Image(), { className: "still", alt: "", loading: "lazy", src: `./stills/${s.dataset.stop}.webp` });
    s.querySelector(".stop-copy")!.prepend(img);
  }
};

async function start() {
  if (still) return goStatic();
  const low = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
  const scenes = import.meta.glob<{ create: StationFactory }>("./world/stations/*.ts");
  const [{ createWorld }, ...made] = await Promise.all([import("./world/world"), ...stops.map((s) => scenes[`./world/stations/${s.dataset.stop}.ts`]())]);
  await document.fonts.load('600 128px "Archivo Variable"').catch(() => []); // the in-world labels are drawn with it
  const world = createWorld(canvas, stops.map((s, i) => ({ create: made[i].create, side: s.dataset.side === "left" ? 1 : s.dataset.side === "right" ? -1 : 0, wide: "wide" in s.dataset })), low ? "low" : "high");

  let boxes: { top: number; hold: number }[] = [], vh = 1, end = 0, shown = -1;
  // Sharpness: never below the screen's own pixels. Extra detail is added while frames stay fast, and removed first when they do not.
  const native = Math.min(devicePixelRatio || 1, low ? 2 : 2.5), best = Math.max(native, low ? native : Math.min(2, native * 1.5)); let pixels = best;
  const measure = () => {
    vh = canvas.clientHeight || innerHeight;
    boxes = stops.map((s) => ({ top: s.offsetTop, hold: Math.max(1, s.offsetHeight - vh) }));
    end = experience.offsetTop;
    // Copy taller than the screen scrolls to its end before it holds.
    stops.forEach((s) => { const c = s.querySelector<HTMLElement>(".stop-copy")!; c.style.top = `${Math.min(0, vh - c.offsetHeight)}px`; });
    world.resize(canvas.clientWidth, vh, pixels);
  };
  measure();
  new ResizeObserver(measure).observe(document.body); addEventListener("resize", measure);

  /** Scroll position to flight position. Between two holds there is one screen of travel. */
  const locate = (y: number) => {
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i], stop = b.top + b.hold;
      if (y <= stop) return { f: i, hold: clamp01((y - b.top) / b.hold) };
      const n = boxes[i + 1];
      if (n && y < n.top) return { f: i + (y - stop) / (n.top - stop), hold: 1 };
    }
    return { f: boxes.length - 1, hold: 1 };
  };

  let y = scrollY, before = performance.now(), slow = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - before) / 1000); before = now;
    // The camera eases toward the native scroll position; the page itself is never intercepted.
    y += (scrollY - y) * (1 - Math.exp(-dt * 9)); if (Math.abs(scrollY - y) < 0.3) y = scrollY;
    const flying = scrollY < end - vh * 0.5;
    if (flying !== "flying" in root.dataset) flying ? (root.dataset.flying = "") : delete root.dataset.flying;
    const { f, hold } = locate(y);
    stops.forEach((s, i) => s.style.setProperty("--show", clamp01(1.12 - Math.abs(f - i) * 4.6).toFixed(3)));
    const current = Math.round(f);
    if (current !== shown) { shown = current; links.forEach((a, i) => (i === current ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      const id = stops[current].id; root.dataset.at = id;
      const area = id === "hero" ? "" : ["experience", "skills"].includes(id) ? "experience" : id === "contact" ? id : "agentgate";
      menu.forEach((a) => (a.hash === `#${area}` ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current"))); }
    world.render(f, hold, now / 1000);
    if (document.hidden) return;
    slow = dt > 0.024 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 40 && pixels > native) { pixels = Math.max(native, pixels - 0.25); slow = 0; world.resize(canvas.clientWidth, vh, pixels); }
  };
  canvas.addEventListener("webglcontextlost", goStatic);
  requestAnimationFrame(frame);
  root.dataset.ready = "";
}
start().catch((e) => { console.error(e); goStatic(); });
