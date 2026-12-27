import { calm, initCalm, onCalm } from "./calm";
import { onTheme, setTheme, theme } from "./theme";

const wide = matchMedia("(min-width: 760px)");
const find = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;

export function initPerson() {
  const top = find(".top"), main = find("main"), menu = find("#menu");
  initBar(top, main);
  const closeWork = initWork();
  initJobs();
  initSwitch(find(".switch.theme"));
  initCalm(find(".switch.motion"));

  menu.addEventListener("click", (e) => { if ((e.target as Element).closest("a")) { menu.hidePopover(); closeWork(); } });
  menu.addEventListener("beforetoggle", (e) => { main.inert = (e as ToggleEvent).newState === "open"; });
  wide.addEventListener("change", () => { menu.hidePopover(); closeWork(); });
}

function initBar(top: HTMLElement, main: HTMLElement) {
  // The marker rests under the current place and rolls to whichever one is pointed at.
  const marker = find(".marker"), name = find(".name"), work = find(".work-button");
  const places = [name, work, ...top.querySelectorAll<HTMLElement>(".place")];
  let current: HTMLElement = name;
  const rest = () => {
    const r = (places.find((p) => p.matches(":hover, [aria-expanded=true]")) ?? current).getBoundingClientRect();
    if (r.width) marker.style.setProperty("--x", `${Math.round(r.left + r.width / 2 - 8)}`);
  };
  for (const p of places) for (const type of ["pointerenter", "pointerleave"]) p.addEventListener(type, rest);
  new MutationObserver(rest).observe(work, { attributeFilter: ["aria-expanded"] });
  document.fonts.ready.then(rest);

  // A link stays current until the section of the next link arrives.
  const links = [...top.querySelectorAll<HTMLAnchorElement>(".panel a, .place")];
  // Skills belongs with Experience, and the bar keeps the order of the page, not of the menu.
  const targets = [...links.map((a) => ({ a, to: a.hash })), { a: links.find((a) => a.hash === "#experience")!, to: "#skills" }]
    .sort((x, y) => find(x.to).compareDocumentPosition(find(y.to)) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
  let shown: HTMLAnchorElement | undefined;
  const update = () => {
    main.style.setProperty("--scrolled", `${Math.max(0, scrollY)}px`);
    const link = targets.filter((t) => find(t.to).getBoundingClientRect().top < innerHeight / 2).at(-1)?.a;
    if (link === shown) return;
    shown = link;
    current = !link ? name : link.closest(".panel") ? work : link;
    for (const a of [...links, work]) a.removeAttribute("aria-current");
    for (const a of [link, current]) if (a && a !== name) a.setAttribute("aria-current", "true");
    rest();
  };
  addEventListener("scroll", update, { passive: true });
  addEventListener("resize", () => { update(); rest(); });
  update();
}

/** One job is open at a time. Where the card fits the screen it is pinned and scrolling moves through the jobs. */
function initJobs() {
  const section = find(".experience"), card = find(".jobs"), roller = find(".roller");
  const jobs = [...card.querySelectorAll<HTMLElement>(".job")], buttons = jobs.map((j) => j.querySelector("button")!);
  let now = -1, pinned = false, start = 0, travel = 0;
  const place = () => {
    const c = card.getBoundingClientRect(), b = buttons[now].getBoundingClientRect();
    roller.style.setProperty("--y", `${Math.round(b.top - c.top + b.height / 2 - roller.offsetHeight / 2)}`);
  };
  const open = (i: number) => {
    if (i === now) return;
    now = i;
    jobs.forEach((j, n) => j.classList.toggle("now", n === i));
    buttons.forEach((b, n) => b.setAttribute("aria-current", String(n === i)));
    place();
  };
  const update = () => { if (pinned) open(Math.min(2, Math.max(0, Math.floor((scrollY - start) / travel * 3)))); };
  const measure = () => {
    card.classList.toggle("live", !calm.matches);
    if (calm.matches) {
      // Without motion all jobs are listed, as they are without a script.
      now = -1; pinned = false;
      section.classList.remove("pinned");
      jobs.forEach((j) => j.classList.remove("now"));
      buttons.forEach((b) => b.removeAttribute("aria-current"));
      return;
    }
    const room = innerHeight - parseFloat(getComputedStyle(document.querySelector(".top")!).height), spare = room - card.offsetHeight;
    pinned = spare >= 16;
    section.classList.toggle("pinned", pinned);
    card.style.setProperty("--drop", `${Math.round(Math.max(8, spare / 2))}px`);
    if (now < 0) open(0);
    if (pinned) {
      travel = parseFloat(getComputedStyle(section, "::after").height);
      start = section.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(section).paddingTop) - parseFloat(getComputedStyle(card).top);
    }
    update();
    place();
  };
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (calm.matches) return;
    if (!pinned) return open(i);
    const held = scrollY >= start && scrollY <= start + travel;
    scrollTo({ top: start + travel * (i + .5) / 3, behavior: held ? "instant" : "smooth" });
  }));
  addEventListener("scroll", update, { passive: true });
  new ResizeObserver(() => requestAnimationFrame(measure)).observe(document.body);
  addEventListener("resize", measure);
  onCalm(measure, true);
  measure();
}

function initWork() {
  const box = find(".work"), button = find(".work-button");
  let timer = 0, pinned = false;
  const isOpen = () => button.getAttribute("aria-expanded") === "true";
  const set = (on: boolean, pin = false) => { clearTimeout(timer); pinned = on && pin; button.setAttribute("aria-expanded", String(on)); };
  const close = () => set(false);

  // A click on a panel that hovering has just opened keeps it open.
  button.addEventListener("click", () => set(!(isOpen() && pinned), true));
  box.addEventListener("pointerenter", (e) => { clearTimeout(timer); if (e.pointerType === "mouse" && wide.matches && !isOpen()) timer = window.setTimeout(() => set(true), 140); });
  box.addEventListener("pointerleave", (e) => { clearTimeout(timer); if (e.pointerType === "mouse" && !pinned) timer = window.setTimeout(close, 280); });
  box.addEventListener("focusout", (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget as Node)) close(); });
  document.addEventListener("pointerdown", (e) => { if (isOpen() && !box.contains(e.target as Node)) close(); });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !isOpen()) return;
    if (box.contains(document.activeElement)) button.focus();
    close();
  });
  return close;
}

function initSwitch(button: HTMLElement) {
  const root = document.documentElement;
  const sync = () => button.setAttribute("aria-checked", String(theme() === "dark"));
  onTheme(sync);
  sync();
  button.addEventListener("click", () => {
    const next = theme() === "dark" ? "light" : "dark";
    if (calm.matches || !document.startViewTransition) return setTheme(next);
    const r = button.getBoundingClientRect();
    root.style.setProperty("--sx", `${r.left + r.width / 2}px`);
    root.style.setProperty("--sy", `${r.top + r.height / 2}px`);
    root.classList.add("turning");
    const turn = document.startViewTransition(() => setTheme(next));
    turn.finished.finally(() => { if (theme() === next) root.classList.remove("turning"); });
  });
}
