import "./styles/spine.css";
import { calm, onCalm } from "./calm";

/** Rolls the ball down the marks as the page scrolls. Places are looked up each time, because the sideways run moves the ids of the projects. */
export function initSpine() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".spine a")], ball = document.querySelector<HTMLElement>(".spine-ball")!, seam = ball.querySelector<HTMLElement>("i")!;
  const root = document.documentElement;
  let shown: HTMLAnchorElement | undefined;
  const update = () => {
    const seen = links.filter((a) => a.offsetParent);
    if (!seen.length) return;
    const end = root.scrollHeight - innerHeight, pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    // Where the page stands after each link is pressed: the ball is on its mark there, and in between the rest of the time.
    const places = seen.map((a) => document.getElementById(a.hash.slice(1))!), tops = places.map((el) => el.getBoundingClientRect().top);
    const stands = places.map((el, i) => Math.min(end, Math.max(0, scrollY + tops[i] - pad - parseFloat(getComputedStyle(el).scrollMarginTop))));
    const now = Math.max(0, tops.filter((t) => t < innerHeight / 2).length - 1);
    const from = Math.max(0, stands.filter((y) => y <= scrollY + 1).length - 1), next = stands[from + 1];
    const at = calm.matches ? now : from + (next > stands[from] ? Math.min(1, Math.max(0, (scrollY - stands[from]) / (next - stands[from]))) : 0);
    const y = at * seen[0].offsetHeight;
    ball.style.transform = `translateY(${y}px)`;
    seam.style.transform = `rotate(${y / (ball.offsetWidth / 2)}rad)`;
    if (seen[now] === shown) return;
    shown?.removeAttribute("aria-current");
    (shown = seen[now]).setAttribute("aria-current", "true");
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", update);
  onCalm(update);
  document.fonts.ready.then(update);
  update();
}
