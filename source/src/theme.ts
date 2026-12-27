export type Theme = "light" | "dark";
const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");
const stored = () => { try { return localStorage.theme as Theme | undefined; } catch { return undefined; } };

export const theme = () => root.dataset.theme as Theme;
export const onTheme = (f: (t: Theme) => void) => document.addEventListener("themechange", () => f(theme()));
/** The page colour of a ground in the current theme, as written in base.css. */
export const groundColour = (ground: string) => ground === "signal" ? "#e8401c" : getComputedStyle(root).getPropertyValue(`--g-${ground}`).trim();

function apply(t: Theme) {
  if (t === theme()) return;
  root.dataset.theme = t;
  document.dispatchEvent(new Event("themechange"));
}
/** The visitor chose: remember it. */
export function setTheme(t: Theme) {
  try { localStorage.theme = t; } catch { /* private mode: the choice lasts for this page */ }
  apply(t);
}
/** Until the visitor chooses, follow the system. */
export function initTheme() {
  system.addEventListener("change", () => { if (!stored()) apply(system.matches ? "dark" : "light"); });
}
