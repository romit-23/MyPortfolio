import "./styles/sideways.css";
import { calm, onCalm } from "./calm";

// The run, in screens of scroll: hold on ProofFit, travel, hold on Research Reader for the magnifier, travel, hold at the end.
const HOLD = .3, FIRST = 1, LOOK = .6, SECOND = .95, END = .35;
const READER = HOLD + FIRST, ROWS = READER + LOOK + SECOND, LENGTH = ROWS + END;
const STOPS: Record<string, number> = { prooffit: 0, reader: READER + .02, guardnet: ROWS, fraud: ROWS + .15 };

/** Where the run is now. `first` and `second` are the two journeys, `look` the stop between them, all from 0 to 1. */
export const run = { on: false, t: -9, x: 0, first: 0, look: 0, second: 0 };

const part = (from: number, length: number) => Math.min(1, Math.max(0, (run.t - from) / length));

/** On a laptop or larger the projects move sideways while the page scrolls down as usual. Anywhere else they stay stacked. */
export function initSideways() {
  const box = document.querySelector<HTMLElement>(".run"), rail = box?.querySelector<HTMLElement>(".rail");
  if (!box || !rail) return;
  const roomy = matchMedia("(min-width: 1000px) and (min-height: 540px) and (min-aspect-ratio: 5/4)");
  const reader = rail.querySelector<HTMLElement>(".reader")!;
  // Links need a real place on the page, so in the run each id moves from its section to a mark at the right scroll height.
  const places = Object.entries(STOPS).map(([id, stop]) => {
    const section = document.getElementById(id)!, mark = document.createElement("i");
    mark.className = "stop";
    mark.style.setProperty("--stop", `${stop}`);
    section.tabIndex = -1;
    return { id, stop, section, mark };
  });
  box.prepend(...places.map((p) => p.mark));
  box.style.setProperty("--length", `${LENGTH}`);

  // The project on screen, kept from the last scroll: by the time a resize is heard, the page has already moved.
  // GuardNet and Fraud share a screen: it counts as GuardNet until the page has moved on a little.
  let here: (typeof places)[number] | undefined;
  const update = () => {
    const r = box.getBoundingClientRect();
    here = r.top < innerHeight / 2 && r.bottom > innerHeight / 2 ? places.filter((p) => (run.on ? p.mark : p.section).getBoundingClientRect().top < innerHeight * (run.on && p.id === "fraud" ? .1 : .5)).at(-1) : undefined;
    if (!run.on) return;
    run.t = -r.top / innerHeight;
    run.first = part(HOLD, FIRST); run.look = part(READER, LOOK); run.second = part(READER + LOOK, SECOND);
    run.x = run.first * reader.offsetLeft + run.second * (rail.scrollWidth - innerWidth - reader.offsetLeft);
    rail.style.transform = `translateX(${-run.x}px)`; // not a custom property: that would restyle every project on each frame
  };
  const set = (on: boolean) => {
    run.on = on;
    box.classList.toggle("sideways", on);
    if (!on) rail.style.transform = "";
    for (const { id, section, mark } of places) { (on ? section : mark).removeAttribute("id"); (on ? mark : section).id = id; }
  };
  const go = (stop: number) => scrollTo({ top: scrollY + box.getBoundingClientRect().top + stop * innerHeight, behavior: "instant" });

  const measure = () => {
    const was = run.on, place = here;
    set(roomy.matches && !calm.matches);
    // Never cut anything off: if a project is taller than the screen, all of them stay stacked.
    // The fraud dots are left out: they are drawn to fit whatever room there is.
    box.classList.add("fitting");
    if (run.on && places.some((p) => p.section.scrollHeight > innerHeight + 1)) set(false);
    box.classList.remove("fitting");
    update();
    if (place && (run.on || was)) run.on ? go(place.stop) : place.section.scrollIntoView({ behavior: "instant" });
  };

  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", measure);
  onCalm(measure);
  measure();
  document.fonts.ready.then(() => {
    if (!here) measure();
    if (run.on && location.hash.slice(1) in STOPS) go(STOPS[location.hash.slice(1)]);
  });

  // Tabbing to a control that is off to the side brings its project back.
  rail.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement, at = places.find((p) => p.section.contains(el));
    if (!run.on || !at || el === at.section || !el.matches(":focus-visible")) return;
    const r = el.getBoundingClientRect();
    if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) go(at.stop);
  });
  // After a link to a project, the next Tab continues from that project.
  document.addEventListener("click", (e) => {
    const hash = (e.target as Element).closest?.<HTMLAnchorElement>("a[href^='#']")?.hash.slice(1);
    const at = run.on && places.find((p) => p.id === hash);
    if (at) setTimeout(() => at.section.focus({ preventScroll: true }));
  });
}
