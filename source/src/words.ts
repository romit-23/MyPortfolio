import { calm } from "./calm";
import { opened } from "./loader";
import { SAY } from "./say";

/** The word tiles of the opening. The button puts in another sentence with its last word missing; the scene hears "newword" and turns the tile on the tower. */
export function initWords() {
  const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
  const say = $<HTMLElement>(".hero-say"), button = $<HTMLElement>(".hero-next"), names = $(".names"), root = document.documentElement;
  const again = (el: Element, name: string) => { el.classList.remove(name); if (calm.matches) return; void (el as HTMLElement).offsetWidth; el.classList.add(name); };
  let n = 0;
  button.addEventListener("click", () => {
    n = (n + 1) % SAY.length;
    const words = SAY[n].split(" "), last = words.length - 1;
    say.classList.remove("play");
    const tiles = words.map((w, i) => {
      const tile = document.createElement("span");
      tile.style.setProperty("--i", String(i));
      if (i === last) { tile.className = "gap"; tile.append(Object.assign(document.createElement("b"), { textContent: w })); } else tile.textContent = w;
      return tile;
    });
    // The empty place never stands alone in a row.
    const end = Object.assign(document.createElement("span"), { className: "end" });
    end.append(tiles[last - 1], " ", tiles[last]);
    say.replaceChildren(...tiles.slice(0, -2).flatMap((t) => [t, " "]), end);
    button.style.setProperty("--turns", String(+(button.style.getPropertyValue("--turns") || 0) + 1));
    document.dispatchEvent(new CustomEvent("newword", { detail: n }));
    again(say, "play"); again(names, "play");
  });
  opened.then(() => again(names, "play"));
  // The name in the menu bar is short while the large one is on the screen.
  new IntersectionObserver(([e]) => root.toggleAttribute("data-past", !e.isIntersecting), { rootMargin: "-72px 0px 0px" }).observe($(".hero h1"));
}
