/**
 * How sharp the 3D is drawn, in real pixels for each CSS pixel. It is settled once, behind the loader, and the page keeps it:
 * nothing gets blurred while somebody scrolls. Phones get their full 2x or 3x; only very large screens are held to PIXELS.
 */
const PIXELS = 5.2e6, SMOOTH = 13;
const native = () => Math.min(devicePixelRatio || 1, 3, Math.max(1, Math.sqrt(PIXELS / (innerWidth * innerHeight))));
/** Never softer than this: 2x on a sharp screen, or the screen's own pixels on an ordinary one. */
const least = () => Math.min(native(), 2);
let share = 1;
export const sharpness = () => Math.max(least(), native() * share);
/** `cost` is how long the heaviest scene takes at the present sharpness, in ms. True if it is now drawn with fewer pixels and should be timed again. */
export function settle(cost: number) {
  if (cost <= SMOOTH || sharpness() <= least()) return false;
  share *= Math.max(0.7, Math.sqrt(SMOOTH / cost));
  return true;
}
