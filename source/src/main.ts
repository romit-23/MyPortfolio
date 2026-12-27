import "@fontsource-variable/rethink-sans";
import "@fontsource-variable/newsreader/opsz.css";
import "./styles/base.css";
import "./styles/scene.css";
import "./styles/evidence.css";
import "./styles/projects.css";
import "./styles/person.css";
import { initLoader } from "./loader";
import { initMotion } from "./motion";
import { groundColour, initTheme, onTheme } from "./theme";
import { initProjects } from "./projects";
import { initPerson } from "./person";

// The ground: whichever section crosses the middle of the screen sets the colour of the whole page.
const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
const paint = () => { theme.content = groundColour(document.body.dataset.ground ?? "light"); };
const grounds = [...document.querySelectorAll<HTMLElement>("main [data-ground]")];
const ground = () => {
  const now = (grounds.filter((g) => g.getBoundingClientRect().top <= innerHeight / 2).at(-1) ?? grounds[0]).dataset.ground!;
  if (now !== document.body.dataset.ground) { document.body.dataset.ground = now; paint(); }
};
addEventListener("scroll", ground, { passive: true });
addEventListener("resize", ground);
ground();

initLoader();
initTheme();
onTheme(paint);
paint();
initMotion();
initProjects();
initPerson();
// The 3D loads after the words, and the page is complete without it.
import("./scene/index").then((m) => m.initScene()).catch(() => { document.documentElement.dataset.static = ""; document.dispatchEvent(new Event("sceneready")); });
