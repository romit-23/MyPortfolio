import { calm } from "./calm";
import { onTap } from "./tap";
import places from "./still.json";

/** Without WebGL the layers are pictures: the one that is tapped swells a little and settles. Places come from scripts/still.mjs. */
export function initStill() {
  // Without WebGL the gate's run is not drawn: its result counts itself in when it is reached.
  const result = document.querySelector<HTMLElement>(".gate-result")!;
  result.classList.add("unseen");
  new IntersectionObserver((seen, watch) => { if (!seen.some((s) => s.isIntersecting)) return; watch.disconnect(); result.classList.replace("unseen", "count"); }, { rootMargin: "0px 0px -15%" }).observe(result);
  onTap((x, y, touch) => {
    if (!("static" in document.documentElement.dataset) || calm.matches) return;
    for (const still of document.querySelectorAll<HTMLElement>(".still")) {
      const box = still.getBoundingClientRect();
      if (y < box.top || y > box.bottom) continue;
      const shape = matchMedia("(max-aspect-ratio: 95/100)").matches ? "tall" : "wide", place = still.closest(".hero") ? "hero" : "contact", { w, h, at } = places[`${place}-${shape}`];
      // The whole picture is in the box: at its right side (the opening's at the bottom right), or in its middle on tall screens.
      const k = Math.min(box.width / w, box.height / h), left = (box.width - w * k) / (shape === "tall" ? 2 : 1), top = (box.height - h * k) / (place === "hero" && shape === "wide" ? 1 : 2), px = (x - box.left - left) / k, py = (y - box.top - top) / k;
      const hit = at.map(([cx, cy, rx, ry]) => ({ cx, cy, rx, ry, d: Math.hypot((cx - px) / rx, (cy - py) / ry) })).filter((b) => b.d < (touch ? 1.2 : 1)).sort((a, b) => a.d - b.d)[0];
      if (!hit) continue;
      const cx = left + hit.cx * k, cy = top + hit.cy * k, layer = document.createElement("div");
      layer.className = "still-layer";
      layer.style.clipPath = `ellipse(${hit.rx * k}px ${hit.ry * k}px at ${cx}px ${cy}px)`;
      layer.style.transformOrigin = `${cx}px ${cy}px`;
      still.append(layer);
      layer.animate({ transform: ["scale(1)", "scale(1.05)", "scale(1)", "scale(1.015)", "scale(1)"], offset: [0, 0.3, 0.65, 0.82, 1] }, { duration: 520, easing: "ease-in-out" }).finished.finally(() => layer.remove());
    }
  });
}
