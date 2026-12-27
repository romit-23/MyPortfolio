import { onTap } from "./tap";
import places from "./still.json";

/** Without WebGL the spheres are pictures: the one that is tapped swells a little and settles. Places come from scripts/still.mjs. */
export function initStill() {
  onTap((x, y, touch) => {
    if (!("static" in document.documentElement.dataset) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const still of document.querySelectorAll<HTMLElement>(".still")) {
      const box = still.getBoundingClientRect();
      if (y < box.top || y > box.bottom) continue;
      const shape = matchMedia("(max-aspect-ratio: 95/100)").matches ? "tall" : "wide", { w, h, at } = places[`${still.closest(".hero") ? "hero" : "contact"}-${shape}`];
      // The picture covers the box from its bottom right corner.
      const k = Math.max(box.width / w, box.height / h), px = (x - box.right) / k + w, py = (y - box.bottom) / k + h;
      const hit = at.map(([cx, cy, r]) => ({ cx, cy, r, d: Math.hypot(cx - px, cy - py) })).filter((b) => b.d < Math.max(b.r, touch ? 22 / k : 0)).sort((a, b) => a.d - b.d)[0];
      if (!hit) continue;
      const cx = box.width - (w - hit.cx) * k, cy = box.height - (h - hit.cy) * k, ball = document.createElement("div");
      ball.className = "still-ball";
      ball.style.clipPath = `circle(${hit.r * k}px at ${cx}px ${cy}px)`;
      ball.style.transformOrigin = `${cx}px ${cy}px`;
      still.append(ball);
      ball.animate({ transform: ["scale(1)", "scale(1.09)", "scale(1)", "scale(1.025)", "scale(1)"], offset: [0, 0.3, 0.65, 0.82, 1] }, { duration: 520, easing: "ease-in-out" }).finished.finally(() => ball.remove());
    }
  });
}
