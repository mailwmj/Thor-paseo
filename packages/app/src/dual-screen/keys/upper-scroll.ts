import { canScrollUpperScreen } from "./key-table";
import { readThorKeyContext } from "./press-context";
import { createStickScrollDriver } from "./stick-scroll-driver";

/**
 * THOR(p2-33): the upper screen's end of the **left** stick (P2-UX §4, card P2-14).
 *
 * `stick-scroll-driver.ts` is the whole behaviour — one step per frame of a held stick, a stream
 * that goes quiet is a released thumb, the newest attached surface is the one that moves. This file
 * is the upper screen's instance of it, and `lower-scroll.ts` is the lower screen's.
 *
 * The permission is the key table's, re-read on every reading: a card or an overlay on the lower
 * screen is asking something, and the upper screen does not move behind an unanswered question.
 */
export const upperScroll = createStickScrollDriver({
  now: () => Date.now(),
  canScroll: () => canScrollUpperScreen(readThorKeyContext()),
});

export type ThorUpperScrollDriver = typeof upperScroll;
