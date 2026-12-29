import "./styles/spine.css";
import { calm, onCalm } from "./calm";

/** Slides a small stack down the marks as the page scrolls. It opens between two marks and is closed on each. Places are looked up each time, because the sideways run moves the ids of the projects. */
export function initSpine() {
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".spine a")], stack = document.querySelector<HTMLElement>(".spine-stack")!;
  const root = document.documentElement;
  let shown: HTMLAnchorElement | undefined;
  const update = () => {
    const seen = links.filter((a) => a.offsetParent);
    if (!seen.length) return;
    const end = root.scrollHeight - innerHeight, pad = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
    // Where the page stands after each link is pressed: the stack is on its mark there, and in between the rest of the time.
    const places = seen.map((a) => document.getElementById(a.hash.slice(1))!), tops = places.map((el) => el.getBoundingClientRect().top);
    const stands = places.map((el, i) => Math.min(end, Math.max(0, scrollY + tops[i] - pad - parseFloat(getComputedStyle(el).scrollMarginTop))));
    const now = Math.max(0, tops.filter((t) => t < innerHeight / 2).length - 1);
    const from = Math.max(0, stands.filter((y) => y <= scrollY + 1).length - 1), next = stands[from + 1];
    const at = calm.matches ? now : from + (next > stands[from] ? Math.min(1, Math.max(0, (scrollY - stands[from]) / (next - stands[from]))) : 0);
    stack.style.transform = `translateY(${at * seen[0].offsetHeight}px)`;
    stack.style.setProperty("--open", Math.sin(Math.PI * (at % 1)).toFixed(3));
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
