import { calm, onCalm } from "./calm";
import { run } from "./sideways";

export function initProjects() {
  initVerdicts();
  initClaim();
  initLook();
  initPayments();
  initViewer();
}

// Position, not IntersectionObserver: main is clipped under the header, so an observer misses words that are part hidden.
function onScroll(update: () => void) {
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  onCalm(update);
  update();
}

/** The versions the gate blocked turn red, one after another, as the dashboard arrives. */
function initVerdicts() {
  const verdicts = document.querySelector<HTMLElement>(".verdicts");
  if (!verdicts) return;
  onScroll(() => verdicts.classList.toggle("unread", !calm.matches && verdicts.getBoundingClientRect().top > innerHeight * .78));
}

/** The false words are marked one after another as the card arrives, and cleared on the way back. */
function initClaim() {
  const claim = document.querySelector<HTMLElement>(".prooffit .claim"), stop = document.querySelector<HTMLElement>(".prooffit");
  if (!claim || !stop) return;
  claim.classList.add("unread");
  // One layer for each tested line, taken from the result itself.
  const tally = document.querySelector<HTMLElement>(".tally")!;
  for (const dd of tally.querySelectorAll("dd")) {
    const [hit, all] = dd.textContent!.match(/\d+/g)!.map(Number), dots = document.createElement("span");
    dots.className = "dots";
    dots.setAttribute("aria-hidden", "true");
    dots.append(...Array.from({ length: all }, (_, i) => { const d = document.createElement("i"); if (i < hit) d.className = "hit"; d.style.setProperty("--i", `${i}`); return d; }));
    dd.previousElementSibling!.append(dots);
  }
  const marks = claim.querySelectorAll("mark");
  onScroll(() => {
    const top = calm.matches ? 0 : stop.getBoundingClientRect().top / innerHeight;
    marks.forEach((m, i) => m.classList.toggle("false", top < .46 - i * .13));
    tally.classList.toggle("counted", top < .34);
  });
}

// Centres of the three places worth a closer look, in the 1600 x 1000 screen: a highlight, its comment, the AI tab.
const LOOK = [[398, 435], [1338, 182], [1450, 100]], ZOOM = 2.1;

/** While the screen is held, a magnifier moves over the real screen and stops at three places. */
function initLook() {
  const section = document.querySelector<HTMLElement>(".reader"), shot = section?.querySelector<HTMLElement>(".shot"), lens = shot?.querySelector<HTMLElement>(".lens");
  const roomy = matchMedia("(min-width: 1000px) and (min-height: 520px)");
  if (!section || !shot || !lens) return;
  const glass = lens.querySelector<HTMLElement>(".glass")!, img = glass.querySelector("img")!, says = lens.querySelectorAll("b");
  const place = (at: number) => {
    const plate = shot.querySelector(".plate")!.getBoundingClientRect(), box = shot.getBoundingClientRect();
    const k = plate.width / 1600, w = glass.offsetWidth, h = glass.offsetHeight;
    const [x, y] = LOOK[at], edge = 14;
    const cx = plate.left - box.left + x * k, cy = plate.top - box.top + y * k;
    const left = Math.min(shot.offsetWidth - w - edge, Math.max(edge, cx - w / 2)), top = Math.min(shot.offsetHeight - lens.offsetHeight - edge, Math.max(edge, cy - h / 2));
    lens.style.transform = `translate(${left}px, ${top}px)`;
    lens.style.setProperty("--turn", `${at * 90}deg`);
    img.style.width = `${1600 * k * ZOOM}px`;
    img.style.transform = `translate(${glass.clientWidth / 2 - x * k * ZOOM}px, ${glass.clientHeight / 2 - y * k * ZOOM}px)`;
    says.forEach((b, i) => b.classList.toggle("on", i === at));
  };
  onScroll(() => {
    section.classList.toggle("tour", roomy.matches && !calm.matches);
    if (calm.matches) return;
    const p = run.on ? (run.first < 1 ? run.first - 1 : run.look) : -section.getBoundingClientRect().top / (section.offsetHeight - innerHeight);
    // Firefox may never load a lazy picture that starts outside its frame.
    if (section.getBoundingClientRect().top < innerHeight * 2) img.loading = "eager";
    lens.classList.toggle("on", roomy.matches && p > -.2);
    if (roomy.matches) place(p < .36 ? 0 : p < .72 ? 1 : 2);
  });
}

const TOTAL = 7692;
// Ten fixed places, as fractions of the field.
const FRAUD = [[.09, .55], [.21, .88], [.34, .3], [.43, .7], [.575, .16], [.62, .93], [.71, .47], [.83, .74], [.885, .12], [.965, .39]];

type Grid = { pitch: number; dot: number; cols: number; rows: number; w: number; h: number };

/**
 * 7,692 has no useful rectangle (it is 12 x 641), so the field is a full rectangle with a smaller
 * full rectangle cut from its corner, and the words sit in the cut. All sizes are device pixels.
 */
export function fitGrid(width: number, dpr: number, wordsW: number, wordsH: number, scale = 1): Grid {
  const css = width / dpr;
  const target = Math.max(4.3, css / 190) * dpr * scale;
  let best: Grid | undefined, bestCost = Infinity;
  for (let pitch = Math.max(3, Math.floor(target * .86)); pitch <= Math.ceil(target * 1.14); pitch++) {
    const dot = Math.max(1, Math.round(pitch * .64));
    const cols = Math.floor((width + pitch - dot) / pitch);
    const minW = Math.ceil(wordsW / pitch), minH = Math.ceil(wordsH / pitch);
    for (let h = minH; h < minH * 1.8; h++) for (let w = minW; w < cols * .92; w++) {
      const rows = (TOTAL + w * h) / cols;
      if (!Number.isInteger(rows) || rows < h * 1.15) continue;
      const spare = width - (cols * pitch - pitch + dot);
      const cost = (w - minW) * pitch + (h - minH) * pitch * 1.5 + spare * 8 + rows * pitch * 4;
      if (cost < bestCost) { bestCost = cost; best = { pitch, dot, cols, rows, w, h }; }
    }
  }
  return best!;
}

function initPayments() {
  const canvas = document.querySelector<HTMLCanvasElement>("#payments");
  const field = canvas?.parentElement, words = field?.querySelector<HTMLElement>(".rare");
  const ctx = canvas?.getContext("2d");
  if (!canvas || !field || !words || !ctx) return;
  const field0 = document.createElement("canvas");
  let grid: Grid, key = "", goal = calm.matches ? 1 : 0, found = goal, last = 0, frame = 0;

  // Each stud from above: a lit brass top in a steel rim.
  const sprite = (light: string, colour: string, rim: string, size: number) => {
    const s = document.createElement("canvas"), c = s.getContext("2d")!, mid = size / 2;
    s.width = s.height = size;
    const disc = (r: number, fill: string | CanvasGradient) => { c.fillStyle = fill; c.beginPath(); c.arc(mid, mid, r, 0, 7); c.fill(); };
    const lit = c.createLinearGradient(size * .2, 0, size * .7, size);
    lit.addColorStop(0, light); lit.addColorStop(1, colour);
    disc(mid, rim);
    disc(mid * .66, lit);
    return s;
  };

  const draw = () => {
    const { pitch, dot, cols, rows, w, h } = grid;
    const fade = 1 - .5 * Math.min(1, found / .4);
    // Found one after another, in the order they are listed.
    const red = new Set(FRAUD.slice(0, Math.floor(Math.max(0, found - .2) / .08 + .001)).map(([x, y]) => {
      const cx = Math.round(x * (cols - 1));
      const top = cx < w ? h : 0;
      return (top + Math.round(y * (rows - 1 - top))) * cols + cx;
    }));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.globalAlpha = fade;
    ctx.drawImage(field0, 0, 0);
    ctx.globalAlpha = 1;
    // Red studs are a little larger, by whole pixels on each side, so they can be found.
    const grow = Math.max(1, Math.round(dot * .5)), fraud = sprite("#ff8a68", "#d9330f", "#ff5a30", dot + 2 * grow);
    for (const i of red) {
      const x = (i % cols) * pitch, y = Math.floor(i / cols) * pitch;
      ctx.clearRect(x, y, dot, dot);
      ctx.drawImage(fraud, x - grow, y - grow);
    }
  };

  // The plain studs never change, so all of them are drawn once and reused as one picture.
  const drawField = () => {
    const { pitch, dot, cols, rows, w, h } = grid, plain = sprite("#e2b673", "#a87a3a", "#85898f", dot), c2 = field0.getContext("2d")!;
    field0.width = canvas.width; field0.height = canvas.height;
    for (let r = 0; r < rows; r++) for (let c = r < h ? w : 0; c < cols; c++) c2.drawImage(plain, c * pitch, r * pitch);
  };

  const layout = () => {
    const dpr = devicePixelRatio || 1, box = field.getBoundingClientRect(), text = words.getBoundingClientRect();
    // Beside GuardNet the studs grow until they fill the height that is left.
    const own = field.parentElement!, all = own.getBoundingClientRect(), after = Math.max(...[...own.children].map((e) => e.getBoundingClientRect().bottom));
    const room = run.on ? all.bottom - parseFloat(getComputedStyle(own).paddingBottom) - after + box.height : 0;
    const next = [box.width, text.width, text.height, dpr, Math.round(room)].join();
    if (next === key) return;
    key = next;
    const gap = Math.max(14, box.width * .026);
    for (const scale of room ? [2, 1.8, 1.65, 1.5, 1.35, 1.2, 1.1, 1, .85] : [1]) {
      grid = fitGrid(Math.floor(box.width * dpr), dpr, (text.width + gap) * dpr, (text.height + gap) * dpr, scale) ?? grid;
      if (grid && (!room || grid.rows * grid.pitch / dpr <= room)) break;
    }
    const { pitch, dot, cols, rows } = grid;
    canvas.width = cols * pitch - pitch + dot;
    canvas.height = rows * pitch - pitch + dot;
    drawField();
    canvas.style.width = `${canvas.width / dpr}px`;
    canvas.style.height = `${canvas.height / dpr}px`;
    // Start on a whole device pixel, or every stud is smeared over two.
    canvas.style.marginLeft = `${Math.round(box.left * dpr) / dpr - box.left}px`;
    draw();
  };

  const tick = (now: number) => {
    const step = (now - last) / 1700;
    last = now;
    found = goal > found ? Math.min(goal, found + step) : Math.max(goal, found - step * 2);
    draw();
    frame = found !== goal ? requestAnimationFrame(tick) : 0;
  };
  const settle = () => {
    if (!grid) return;
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  };

  document.fonts.ready.then(() => new ResizeObserver(() => requestAnimationFrame(layout)).observe(document.body));
  onScroll(() => {
    if (calm.matches) { goal = 1; if (found !== 1) { found = 1; if (grid) draw(); } return; }
    const r = field.getBoundingClientRect(), next = (r.top < innerHeight * .56 || r.bottom < innerHeight) && r.left < innerWidth * .8 ? 1 : 0;
    if (next !== goal) { goal = next; settle(); }
  });
}

function initViewer() {
  const dialog = document.querySelector<HTMLDialogElement>("dialog.viewer");
  const pan = dialog?.querySelector<HTMLElement>(".pan"), caption = dialog?.querySelector("figcaption");
  if (!dialog || !pan || !caption) return;
  let opener: HTMLAnchorElement | null = null;

  document.addEventListener("click", (e) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[data-view]");
    if (!a || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    opener = a;
    const img = new Image(+a.dataset.w!, +a.dataset.h!);
    img.src = a.href;
    img.alt = a.dataset.alt ?? a.querySelector("img")?.alt ?? "";
    dialog.style.setProperty("--w", a.dataset.w!);
    dialog.style.setProperty("--h", a.dataset.h!);
    dialog.classList.toggle("large", innerWidth < 700);
    pan.replaceChildren(img);
    caption.textContent = a.dataset.note ?? "";
    dialog.showModal();
    pan.scrollTo(0, 0);
  });

  dialog.addEventListener("click", (e) => {
    const t = e.target as Element;
    if (t instanceof HTMLImageElement) {
      const r = t.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      dialog.classList.toggle("large");
      pan.scrollTo(x * pan.scrollWidth - pan.clientWidth / 2, y * pan.scrollHeight - pan.clientHeight / 2);
    } else if (!t.closest("button, figcaption")) dialog.close();
  });
  dialog.addEventListener("close", () => { pan.replaceChildren(); opener?.focus({ preventScroll: true }); });
}
