import { initStill } from "./still";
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
// The 3D loads after the words, and the page is complete without it.
import("./scene/index").then((m) => m.initScene()).catch(() => { document.documentElement.dataset.static = ""; document.dispatchEvent(new Event("sceneready")); });
