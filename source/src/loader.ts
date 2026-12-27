import "./styles/loader.css";

const root = document.documentElement;
// Times count from the moment the page was asked for. GIVE_UP is when loader.css hides the loader by itself.
const ROLL = 1300, LONGEST = 4500, GIVE_UP = 6500, ZOOM = 1300, QUICK = 450, FAR = 0.62;
let announce = () => {};
/** Resolves when the opening starts to show: at once if there is no loader. */
export const opened = new Promise<void>((done) => { announce = done; });
export const waiting = () => root.dataset.loading === "wait";

/** `data-loading` is set in the head of index.html, before the first paint. */
export function initLoader() {
  if (!waiting()) return announce();
  const started = performance.now();
  if (started > GIVE_UP) { delete root.dataset.loading; document.querySelector(".loader")!.remove(); return announce(); }
  const after = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const scene = new Promise((done) => document.addEventListener("sceneready", done, { once: true }));
  // The sphere always finishes rolling in, and a slow connection never holds the page for long.
  Promise.race([Promise.all([scene, document.fonts.ready, after(ROLL)]), after(Math.max(0, LONGEST - started))]).then(() => open(ZOOM));
  const skip = () => open(QUICK), signs = ["pointerdown", "keydown", "wheel", "touchmove", "scroll"];
  signs.forEach((s) => addEventListener(s, skip, { passive: true }));

  function open(time: number) {
    if (!waiting()) return;
    signs.forEach((s) => removeEventListener(s, skip));
    root.dataset.loading = "open";
    try { sessionStorage.opened = "1"; } catch { /* private mode: it plays again next time */ }
    announce();
    fly(performance.now() - started < ROLL ? Math.min(time, QUICK) : time);
  }
}

/** The sphere comes to the camera and turns into a window; behind it the opening grows to its real size. */
function fly(time: number) {
  const loader = document.querySelector<HTMLElement>(".loader")!, ball = loader.querySelector<HTMLElement>(".loader-ball")!;
  const small = ball.offsetWidth / 2, large = Math.hypot(innerWidth, innerHeight) / 2 + 2;
  const edge = Math.min(innerWidth, innerHeight) / 2 - 2;
  const parts = [...document.querySelectorAll<HTMLElement>("#scene, .hero > *")];
  // Every part grows from the middle of the screen, so they move as one picture.
  for (const el of parts) { const r = el.getBoundingClientRect(); el.style.transformOrigin = `${innerWidth / 2 - r.left}px ${innerHeight / 2 - r.top}px`; }
  ball.style.animation = "none";
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - start) / time)), e = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    if (t === 1) {
      for (const el of parts) el.style.transform = el.style.transformOrigin = "";
      delete root.dataset.loading;
      loader.remove();
      return;
    }
    const r = small * (large / small) ** e;
    // Never smaller than the window, or the edge of the 3D picture would show in it.
    const scale = `scale(${Math.min(1, Math.max(FAR ** (1 - e), r / edge))})`;
    loader.style.setProperty("--r", `${r}px`);
    ball.style.transform = `scale(${r / small})`;
    ball.style.opacity = `${1 - Math.min(1, e / 0.45)}`;
    for (const el of parts) el.style.transform = scale;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
