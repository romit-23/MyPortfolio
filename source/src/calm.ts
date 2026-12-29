/** Whether the page moves: always, until the visitor switches it off with the button. The device setting is not followed (Romit's choice). `data-calm` is first set in the head of index.html. */
const root = document.documentElement;

export const calm = { get matches() { return "calm" in root.dataset; } };
/** `early` is for the parts that change the height of the page: the sideways run finds its place again after them. */
export const onCalm = (f: () => void, early = false) => document.addEventListener("motionchange", f, early);

function apply(on: boolean) {
  if (on === calm.matches) return;
  // Several sections are shorter without motion: keep the one on screen where it is. The sideways run does that itself.
  const middle = (el: Element) => { const r = el.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.bottom > innerHeight / 2; };
  const here = [...document.querySelectorAll("main section")].filter(middle).at(-1), top = here?.getBoundingClientRect().top ?? 0;
  const sideways = () => !!here?.closest(".sideways"), was = sideways();
  root.toggleAttribute("data-calm", on);
  document.dispatchEvent(new Event("motionchange"));
  if (!here || was || sideways()) return;
  const now = here.getBoundingClientRect(), want = Math.max(top, Math.min(0, innerHeight - now.height));
  scrollTo({ top: scrollY + now.top - want, behavior: "instant" });
}

export function initCalm(button: HTMLElement) {
  const sync = () => { button.setAttribute("aria-checked", String(!calm.matches)); button.title = calm.matches ? "Turn motion on" : "Turn motion off"; };
  onCalm(sync);
  sync();
  button.addEventListener("click", () => {
    const on = !calm.matches;
    try { localStorage.motion = on ? "off" : "on"; } catch { /* private mode: the choice lasts for this page */ }
    apply(on);
  });
}
