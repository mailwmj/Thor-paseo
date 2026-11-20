import type { FocusScrollViewport } from "@/components/ui/focus-scroll";
import { canScrollLowerScreen } from "./key-table";
import { readThorKeyContext } from "./press-context";
import { createStickScrollDriver, type ThorStickScrollSink } from "./stick-scroll-driver";

/**
 * THOR(p2-33b): the lower screen's end of the **right** stick (P2-33's table: ↑↓ scrolls the lower
 * screen — the page it shows, or the menu or sheet on top of it).
 *
 * The frame arithmetic is the shared one, because it is the same pad: one step per frame of a held
 * stick, and a stream that goes quiet is a released thumb (`stick-scroll-driver.ts`). What differs is
 * which screen may move, and that is the key table's answer, re-read on every reading exactly as the
 * upper driver reads its own.
 *
 * The priority inside this screen is the sinks' own: whatever attached last is what the stick moves.
 * A menu or a sheet attaches its scroller when it opens and detaches it when it closes, so the page
 * under it stops being the target without either of them knowing about the other.
 */
export const lowerScroll = createStickScrollDriver({
  now: () => Date.now(),
  canScroll: () => canScrollLowerScreen(readThorKeyContext()),
});

export type ThorLowerScrollDriver = typeof lowerScroll;

/**
 * Everything the lower screen's scroller does for the stick, plus the box it scrolls in.
 *
 * `viewport` is what makes a stick scroll different from a touch one (P2-33b): the ring is hidden
 * while the content moves, so the next press has to land on a stop the user can see, and the box is
 * how "can see" is answered — in window coordinates, the way `focus-scroll.ts` measures it.
 */
export interface ThorLowerScrollSink extends ThorStickScrollSink {
  viewport?(): FocusScrollViewport | null;
  /** The sink belongs to the active menu trap. */
  ownsFocusTrap?: boolean;
}
