/**
 * A mouse wheel moves the page in steps; here each step becomes a short glide. Trackpads, touch, keys, links and the scroll bar
 * keep the browser's own scrolling. It also puts the page and everything drawn from its position in the same frame.
 */
export function initGlide() {
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), root = document.documentElement;
  let to = 0, at = 0, frame = 0, last = 0, heard = 0, wheel = false;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  const end = () => root.scrollHeight - innerHeight;
  const step = (now: number) => {
    // Something else moved the page (a link, a resize): let it.
    if (Math.abs(scrollY - at) > 2) return stop();
    const dt = last ? Math.min(50, Math.max(0, now - last)) : 16; last = now;
    at += (to - at) * (1 - Math.exp(-dt / 115));
    if (Math.abs(to - at) < 0.4) at = to;
    scrollTo({ top: at, behavior: "instant" });
    frame = at === to ? 0 : requestAnimationFrame(step);
  };
  /** The first event of a movement tells a wheel from a trackpad: a wheel starts with a whole notch. */
  const notch = (e: WheelEvent) => e.deltaMode === 1 || (Math.abs(e.deltaY) >= 40 && Number.isInteger((e as WheelEvent & { wheelDeltaY: number }).wheelDeltaY / 120));

  addEventListener("wheel", (e) => {
    if (e.timeStamp - heard > 180) wheel = notch(e);
    heard = e.timeStamp;
    if (!wheel || calm.matches || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.metaKey || e.deltaX || root.dataset.loading) return stop();
    if ((e.target as Element).closest?.("dialog, :popover-open")) return;
    e.preventDefault();
    if (!frame) { to = at = scrollY; last = 0; }
    to = Math.min(end(), Math.max(0, to + e.deltaY * (e.deltaMode === 1 ? 34 : 1)));
    frame ||= requestAnimationFrame(step);
  }, { passive: false });
  for (const type of ["keydown", "pointerdown", "touchstart", "resize", "blur"]) addEventListener(type, stop, { passive: true });
}
