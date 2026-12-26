import { create as hero } from "./hero";
import type { StationFactory } from "../types";
/** The opening played backwards: the blocks gather into the R again. */
export const create: StationFactory = (quality) => { const s = hero(quality); return { group: s.group, update: (p, t, cursor) => s.update(1 - Math.min(0.4, p * 1.1), t, cursor) }; };
