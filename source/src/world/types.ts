import type * as THREE from "three";

/** Where the mouse meets the subject's upright plane, in the station's own units. Null on touch screens and when the mouse is away. */
export interface Cursor { x: number; y: number }

/** One subject on the flight. Built once, then driven only by update(). */
export interface Station {
  group: THREE.Group;
  /**
   * p: scroll progress. 0-0.3 camera flies in, 0.3-0.7 camera holds (visitor reads), 0.7-1 flies out.
   * t: seconds, for small ambient motion only. The state must be a pure function of (p, t), so scrolling back reverses it.
   * The one exception is the opening R, whose blocks spring away from the cursor and settle back.
   * With reduced motion the core calls update(0.6, 0) once.
   */
  update(p: number, t: number, cursor?: Cursor | null): void;
}
export type Quality = "high" | "low"; // low = phones: about a third of the instances
export type StationFactory = (quality: Quality) => Station;
