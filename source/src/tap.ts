/**
 * Calls `run` for a mouse press at once, and for a finger only when it lifts without having scrolled.
 * Not `click`: Safari on iPhones does not send it for a plain part of the page.
 */
export function onTap(run: (x: number, y: number, touch: boolean) => void) {
  let down: PointerEvent | null = null;
  const control = (e: Event) => !!(e.target as Element).closest?.("a, button, dialog, [popover]");
  addEventListener("pointerdown", (e) => {
    down = null;
    if (e.button || !e.isPrimary || control(e)) return;
    if (e.pointerType === "mouse") run(e.clientX, e.clientY, false);
    else down = e;
  });
  addEventListener("pointerup", (e) => {
    if (down?.pointerId === e.pointerId && e.timeStamp - down.timeStamp < 600 && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 12) run(e.clientX, e.clientY, true);
    down = null;
  });
  addEventListener("pointercancel", () => { down = null; });
}
