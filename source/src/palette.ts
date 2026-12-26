/**
 * One night, ending at sunrise. Each stop has its own light, and this file is the only place colours are set:
 * the 3D city and the text both read it. main = walls and fog, accent = lit windows and highlights,
 * light = text and paper, ink = the dark ground behind text.
 */
export interface Tone { main: string; accent: string; light: string; ink: string }
export const TONES: Record<string, Tone> = {
  hero:       { main: "#1d56c9", accent: "#ffb45e", light: "#f1f5ff", ink: "#050a1a" }, // midnight, windows lit
  agentgate:  { main: "#1a6fc4", accent: "#ffa463", light: "#f0f6ff", ink: "#040d1b" },
  decides:    { main: "#1583b0", accent: "#ffc163", light: "#eef8fc", ink: "#03111a" },
  prooffit:   { main: "#0f8f92", accent: "#ffd166", light: "#effaf8", ink: "#031415" }, // the last dark hour, sea green
  reader:     { main: "#1c8a78", accent: "#ffcf70", light: "#f1faf5", ink: "#041412" },
  guardnet:   { main: "#4a78a8", accent: "#ffab85", light: "#f5f7fb", ink: "#0a1220" }, // grey-blue, first light
  paper:      { main: "#7d7396", accent: "#ffb091", light: "#faf6f8", ink: "#130f1b" },
  fraud:      { main: "#b2607a", accent: "#ffc48f", light: "#fff5f3", ink: "#1b0c14" }, // rose
  experience: { main: "#cf5963", accent: "#ffcf8c", light: "#fff6f1", ink: "#1e0b0f" }, // coral
  skills:     { main: "#dd6548", accent: "#ffd485", light: "#fff7ee", ink: "#200d08" }, // the sun is close
  contact:    { main: "#ef7d48", accent: "#ffd970", light: "#fffaf0", ink: "#221006" }, // sunrise
};
export const paint = (el: HTMLElement, id: string) => { const t = TONES[id]; for (const k in t) el.style.setProperty(`--${k}`, t[k as keyof Tone]); };
