import { initStill } from "./still";
import { initWords } from "./words";
import "@fontsource-variable/rethink-sans";
import "@fontsource-variable/newsreader/opsz.css";
import "./styles/base.css";
import "./styles/scene.css";
import "./styles/evidence.css";
import "./styles/projects.css";
import "./styles/person.css";
import { initGlide } from "./glide";
import { initLoader } from "./loader";
import { initMotion } from "./motion";
import { groundColour, initTheme, onTheme } from "./theme";
import { initProjects } from "./projects";
import { initPerson } from "./person";
import { initSideways } from "./sideways";
import { initSpine } from "./spine";

// First: everything below reads where the sideways run is.
initSideways();

// The ground: whichever section crosses the middle of the screen sets the colour of the whole page.
const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const paint = () => { theme.content = groundColour(document.body.dataset.ground ?? "light"); };
const grounds = [...document.querySelectorAll<HTMLElement>("main [data-ground]")];
let turning = 0;
const ground = () => {
  const now = (grounds.filter((g) => { const r = g.getBoundingClientRect(); return r.top <= innerHeight / 2 && r.left <= innerWidth / 2; }).at(-1) ?? grounds[0]).dataset.ground!;
  if (now === document.body.dataset.ground) return;
  document.body.dataset.ground = now;
  paint();
  // The words change once the ground is part of the way there, so they can always be read.
  clearTimeout(turning);
  if (document.body.dataset.words) turning = window.setTimeout(() => { document.body.dataset.words = now; }, 110);
  else document.body.dataset.words = now;
};
addEventListener("scroll", ground, { passive: true });
addEventListener("resize", ground);
ground();

initLoader();
initGlide();
initTheme();
onTheme(paint);
paint();
initMotion();
initProjects();
initPerson();
initSpine();
initStill();
initWords();
// A direct link: the browser picks its place before the fonts are in, and the page then changes height. Go there again, unless the visitor has moved.
const aim = location.hash && (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "navigate" ? location.hash.slice(1) : "";
if (aim) {
  let mine = true;
  const land = () => { if (mine) document.getElementById(aim)?.scrollIntoView({ behavior: "instant" }); };
  for (const e of ["wheel", "touchstart", "pointerdown", "keydown"]) addEventListener(e, () => { mine = false; }, { passive: true, once: true });
  document.fonts.ready.then(land);
  document.addEventListener("sceneready", () => { land(); mine = false; }, { once: true });
}
// The 3D loads after the words, and the page is complete without it.
import("./scene/index").then((m) => m.initScene()).catch(() => { document.documentElement.dataset.static = ""; document.dispatchEvent(new Event("sceneready")); });
