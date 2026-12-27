import "./styles/motion.css";
import { calm, onCalm } from "./calm";
import { opened } from "./loader";

const LINE = 700, OVERLAP = 0.8;
const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;

/** The real lines of a heading, measured from its text, in its own coordinates. */
function lines(el: HTMLElement) {
  const box = el.getBoundingClientRect(), style = getComputedStyle(el), size = parseFloat(style.fontSize);
  const height = parseFloat(style.lineHeight) || size * 1.1;
  const found: { left: number; right: number; middle: number }[] = [];
  const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  while (texts.nextNode()) {
    range.selectNodeContents(texts.currentNode);
    for (const r of range.getClientRects()) {
      if (r.width < 3) continue;
      const middle = (r.top + r.bottom) / 2 - box.top, line = found.find((l) => Math.abs(l.middle - middle) < height / 2);
      const left = r.left - box.left, right = r.right - box.left;
      if (line) { line.left = Math.min(line.left, left); line.right = Math.max(line.right, right); }
      else found.push({ left, right, middle });
    }
  }
  const pad = size * 0.04;
  return found.sort((a, b) => a.middle - b.middle).map((l) => ({ left: l.left - pad, width: l.right - l.left + pad * 2, top: l.middle - height / 2 + pad, height: height + pad }));
}

/** Ends the wipe that is running, if there is one. */
let finish: (() => void) | undefined;

/** Runs one wipe. The text itself is never touched: the heading is clipped to what the bars have reached. */
function wipe(el: HTMLElement, done: () => void) {
  const rows = lines(el);
  const bars = rows.map((l) => {
    const bar = document.createElement("span");
    bar.className = "wipe-bar";
    bar.setAttribute("aria-hidden", "true");
    bar.style.cssText = `left:${l.left}px;top:${l.top}px;width:${l.width}px;height:${l.height}px`;
    return bar;
  });
  el.append(...bars);
  el.dataset.wipe = "on";
  const start = performance.now();
  let frame = 0;
  const end = () => {
    finish = undefined;
    cancelAnimationFrame(frame);
    removeEventListener("resize", end);
    bars.forEach((b) => b.remove());
    el.style.clipPath = "";
    el.dataset.wipe = "done";
    done();
  };
  const step = (now: number) => {
    const right: string[] = [], left: string[] = [];
    let busy = false;
    rows.forEach((l, i) => {
      const t = (now - start) / LINE - i * (1 - OVERLAP);
      const front = ease(t / 0.6), back = ease((t - 0.4) / 0.6);
      if (t < 1) busy = true;
      bars[i].style.transform = `translateX(${back * l.width}px) scaleX(${Math.max(0, front - back)})`;
      const x = l.left + Math.max(0, front * l.width - 1.5), bottom = l.top + l.height;
      right.push(`${x}px ${l.top}px`, `${x}px ${bottom}px`);
      left.unshift(`${l.left}px ${bottom}px`, `${l.left}px ${l.top}px`);
    });
    if (!busy) return end();
    el.style.clipPath = `polygon(${[...right, ...left].join()})`;
    frame = requestAnimationFrame(step);
  };
  addEventListener("resize", end);
  finish = end;
  step(start);
}

/** A key phrase is marked as it arrives and cleared on the way back. The statement marks its own, word by word. */
function highlight() {
  const marks = [...document.querySelectorAll<HTMLElement>(".hl")].filter((m) => !m.closest(".statement"));
  marks.forEach((m) => m.classList.toggle("wait", !calm.matches));
  const update = () => marks.map((m) => calm.matches || m.getBoundingClientRect().top < innerHeight * 0.94).forEach((on, i) => marks[i].classList.toggle("wait", !on));
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  onCalm(update);
  // The opening headline is read first, then marked.
  Promise.all([document.fonts.ready, opened]).then(() => setTimeout(update, 900));
}

/** The lines of a heading come in from opposite sides with the scroll and meet. */
function slide(el: HTMLElement) {
  for (const node of [...el.childNodes]) {
    if (!(node instanceof Text)) { (node as HTMLElement).classList.add("slide-word"); continue; }
    node.replaceWith(...node.data.split(/(\s+)/).filter(Boolean).map((t) => t.trim() ? Object.assign(document.createElement("span"), { className: "slide-word", textContent: t }) : " "));
  }
  const words = [...el.querySelectorAll<HTMLElement>(".slide-word")];
  const update = () => {
    const top = el.getBoundingClientRect().top / innerHeight, rest = calm.matches ? 0 : (1 - Math.min(1, Math.max(0, (0.98 - top) / 0.28))) ** 2;
    let line = -1, last = -Infinity;
    for (const w of words) {
      if (w.offsetTop > last + 4) { line++; last = w.offsetTop; }
      w.style.transform = rest ? `translateX(${(line % 2 ? 1 : -1) * rest * innerWidth * 0.8}px)` : "";
    }
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  onCalm(update);
  document.fonts.ready.then(update);
}

export function initMotion() {
  document.querySelectorAll<HTMLElement>("[data-slide]").forEach(slide);
  highlight();
  let waiting = [...document.querySelectorAll<HTMLElement>("[data-wipe]")].filter((el) => el.getBoundingClientRect().top >= innerHeight);
  waiting.forEach((el) => { el.dataset.wipe = "wait"; });
  let playing = false, ready = false, queued = 0;
  const check = () => {
    queued = 0;
    if (calm.matches) return; // motion.css shows every heading
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
    waiting = waiting.filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.height || r.top > innerHeight * (atEnd ? 1 : 0.86) || r.left > innerWidth * 0.8) return true;
      if (r.bottom < 0) { el.dataset.wipe = "done"; return false; }
      if (playing || !ready) return true;
      playing = true;
      wipe(el, () => { playing = false; check(); });
      return false;
    });
  };
  const ask = () => { queued ||= requestAnimationFrame(check); };
  addEventListener("scroll", ask, { passive: true });
  addEventListener("resize", ask);
  addEventListener("pageshow", ask);
  onCalm(() => {
    finish?.();
    // Words that are already on screen stay: only the ones further down are wiped in.
    waiting = waiting.filter((el) => { const seen = el.getBoundingClientRect().top < innerHeight; if (seen) el.dataset.wipe = "done"; return !seen; });
  });
  const go = () => { ready = true; ask(); };
  document.fonts.ready.then(go, go);
}
