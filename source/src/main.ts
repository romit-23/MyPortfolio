import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/hanken-grotesk";
import "./style.css";
import { TONES, paint } from "./palette";
import { clamp01, lerp, smooth } from "./world/kit";
import type { StationFactory } from "./world/types";

const root = document.documentElement;
const canvas = document.querySelector<HTMLCanvasElement>("#world")!;
const stops = [...document.querySelectorAll<HTMLElement>(".stop")];
const say = document.querySelector<HTMLElement>(".say")!, closer = document.querySelector<HTMLElement>(".closer")!;
const links = [...document.querySelectorAll<HTMLAnchorElement>("nav.stops a")];
const menu = [...document.querySelectorAll<HTMLAnchorElement>('#menu a[href^="#"]')];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Everything stays readable without the scene. */
const goStatic = () => {
  if ("static" in root.dataset) return;
  root.dataset.static = ""; closer.classList.remove("live"); for (const el of [say, closer, ...closer.querySelectorAll<HTMLElement>(".sheet, .spot")]) el.removeAttribute("style"); say.querySelectorAll("span").forEach((w) => w.removeAttribute("style")); canvas.hidden = true; document.querySelector(".jobs")!.classList.remove("live");
  for (const s of stops) {
    paint(s, s.id);
    const img = Object.assign(new Image(), { className: "still", alt: "", loading: "lazy", src: `./stills/${s.dataset.stop}.webp` });
    s.querySelector(".stop-copy")!.prepend(img);
  }
};

async function start() {
  if (still) return goStatic();
  const low = matchMedia("(pointer: coarse)").matches || innerWidth < 760;
  const scenes = import.meta.glob<{ create: StationFactory }>("./world/stations/*.ts");
  const [{ createWorld }, ...made] = await Promise.all([import("./world/world"), ...stops.map((s) => scenes[`./world/stations/${s.dataset.stop}.ts`]())]);
  await document.fonts.load('640 112px "Hanken Grotesk Variable"').catch(() => []); // the in-world labels are drawn with it
  const world = createWorld(canvas, stops.map((s, i) => ({ create: made[i].create, side: s.dataset.side === "left" || s.dataset.subject === "right" ? 1 : s.dataset.side === "right" ? -1 : 0, wide: "wide" in s.dataset, between: !!s.nextElementSibling?.matches(".between"), tone: TONES[s.id] })), low ? "low" : "high");

  let boxes: { top: number; hold: number }[] = [], vh = 1, shown = -1;
  // Sharpness: never below the screen's own pixels. Extra detail is added while frames stay fast, and removed first when they do not.
  const native = Math.min(devicePixelRatio || 1, low ? 2 : 2.5), best = Math.max(native, low ? native : Math.min(2, native * 1.5)); let pixels = best;
  const measure = () => {
    vh = canvas.clientHeight || innerHeight;
    boxes = stops.map((s) => ({ top: s.offsetTop, hold: Math.max(1, s.offsetHeight - vh) }));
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

  // Experience shows one job at a time: scrolling moves through them, and a title jumps to its own place in the scroll.
  const at = stops.findIndex((s) => s.id === "experience"), jobs = [...stops[at].querySelectorAll<HTMLElement>(".job")]; let job = -1;
  jobs.forEach((j, i) => {
    const h = j.querySelector("h3")!, b = document.createElement("button"); b.type = "button"; b.append(...h.childNodes); h.append(b);
    b.addEventListener("click", () => scrollTo({ top: boxes[at].top + boxes[at].hold * (i + 0.5) / jobs.length, behavior: "smooth" }));
  });
  stops[at].querySelector(".jobs")!.classList.add("live");
  const showJob = (n: number) => { if (n === job) return; job = n; jobs.forEach((j, i) => { j.classList.toggle("on", i === n); const b = j.querySelector("h3 button")!; i === n ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); }); };
  measure();

  addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") world.point(e.clientX, e.clientY); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => world.point(null));

  // The statement lights up word by word as you scroll.
  const words: HTMLElement[] = [], walker = document.createTreeWalker(say, NodeFilter.SHOW_TEXT), texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  for (const text of texts) text.replaceWith(...text.data.split(/(\s+)/).map((w) => { if (!w.trim()) return w; const s = document.createElement("span"); s.textContent = w; words.push(s); return s; }));
  // Closer look: the sheet moves so each row in turn fills the frame, and a frame of shade leaves only that row bright.
  const steps = [...closer.querySelectorAll<HTMLElement>("li")], view = closer.querySelector<HTMLElement>(".frame")!, sheet = closer.querySelector<HTMLElement>(".sheet")!, spot = closer.querySelector<HTMLElement>(".spot")!;
  const W = 1680, H = 890, ZOOM_ROOM = 0.94; let shots: { x: number; y: number; s: number; box: number[] }[] = [];
  const plan = () => {
    const fw = view.clientWidth, fh = view.clientHeight, small = fw < 560;
    shots = steps.map((li) => {
      const box = ((small && li.dataset.spotPhone) || li.dataset.spot!).split(" ").map(Number), [x, y, w, h] = box, whole = w === W;
      const s = whole ? fw / W : Math.min((fw * ZOOM_ROOM) / w, 1);
      const pin = (want: number, size: number, frame: number) => size * s < frame ? (frame - size * s) / 2 : Math.min(0, Math.max(frame - size * s, want));
      return { s, box, x: pin(fw / 2 - (x + w / 2) * s, W, fw), y: pin(fh / 2 - (y + h / 2) * s, H, fh) };
    });
  };
  plan(); new ResizeObserver(plan).observe(view); closer.classList.add("live");
  const through = (el: HTMLElement) => { const r = el.getBoundingClientRect(); return r.bottom < 0 || r.top > vh ? null : -r.top / Math.max(1, r.height - vh); };
  let step = -1;
  const between = () => {
    const a = through(say);
    // Both leave before the next subject arrives behind them.
    if (a !== null) { say.style.opacity = clamp01((1.16 - a) / 0.14).toFixed(3); const n = clamp01((a + 0.25) / 1.05) * (words.length + 4); words.forEach((w, i) => { w.style.opacity = (0.16 + 0.84 * clamp01((n - i) / 4)).toFixed(3); }); }
    const b = through(closer);
    if (b !== null) {
      closer.style.opacity = clamp01((1.075 - b) / 0.065).toFixed(3);
      const q = Math.min(steps.length - 0.001, clamp01(b) * steps.length), i = Math.floor(q), m = i ? smooth(0, 0.35, q - i) : 1, to = shots[i], from = shots[Math.max(0, i - 1)];
      const mix = (u: number, v: number) => lerp(u, v, m);
      sheet.style.transform = `translate(${mix(from.x, to.x)}px, ${mix(from.y, to.y)}px) scale(${mix(from.s, to.s)})`;
      const [x, y, w, h] = to.box.map((v, j) => mix(from.box[j], v)); Object.assign(spot.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, opacity: i ? (i === 1 ? m : 1).toFixed(3) : "0" });
      const now = m < 0.5 ? Math.max(0, i - 1) : i;
      if (now !== step) { step = now; steps.forEach((li, j) => li.classList.toggle("on", j === now)); }
    }
  };

  let y = scrollY, before = performance.now(), slow = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - before) / 1000); before = now;
    // The camera eases toward the native scroll position; the page itself is never intercepted.
    y += (scrollY - y) * (1 - Math.exp(-dt * 9)); if (Math.abs(scrollY - y) < 0.3) y = scrollY;
    const { f, hold } = locate(y);
    stops.forEach((s, i) => s.style.setProperty("--show", clamp01(1.12 - Math.abs(f - i) * 4.6).toFixed(3)));
    showJob(f < at ? 0 : f > at ? jobs.length - 1 : Math.min(jobs.length - 1, Math.floor(hold * jobs.length)));
    between();
    const current = Math.round(f);
    if (current !== shown) { shown = current; links.forEach((a, i) => (i === current ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
      const id = stops[current].id; root.dataset.at = id; paint(root, id);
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
