import type { FocusScrollViewport } from "@/components/ui/focus-scroll";
import { isStickAtRest, THOR_STICK_DEADZONE, THOR_STICK_FLICK_THRESHOLD } from "./stick-deflection";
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
type EdgeSink = ThorStickScrollSink & {
  edgeState?: (direction: "up" | "down") => boolean | "unknown";
};
const sinks: EdgeSink[] = [];
let active = false;
let initialDirection = 0;
let edgeCandidate = false;
let candidateSink: EdgeSink | undefined;

const driver = createStickScrollDriver({
  now: () => Date.now(),
  canScroll: () => canScrollLowerScreen(readThorKeyContext()),
  onStop: () => {
    edgeCandidate = false;
  },
});

export const lowerScroll = {
  attach(sink: EdgeSink) {
    sinks.push(sink);
    const detach = driver.attach(sink);
    return () => {
      detach();
      const index = sinks.lastIndexOf(sink);
      if (index >= 0) sinks.splice(index, 1);
      if (candidateSink === sink) edgeCandidate = false;
    };
  },
  publish(axisY: number, axisX = 0) {
    if (isStickAtRest({ x: axisX, y: axisY })) {
      active = false;
      edgeCandidate = false;
      candidateSink = undefined;
    } else if (!active) {
      active = true;
      initialDirection = Math.sign(axisY);
      candidateSink = sinks.at(-1);
      edgeCandidate =
        Math.abs(axisY) > THOR_STICK_DEADZONE &&
        canScrollLowerScreen(readThorKeyContext()) &&
        candidateSink?.edgeState?.(axisY < 0 ? "up" : "down") === false;
    } else if (Math.sign(axisY) !== initialDirection) {
      edgeCandidate = false;
    }
    driver.publish(axisY);
  },
  takeEdgeOpportunity(
    direction: number,
    axisY: number,
    canScroll: boolean | "unknown",
    sink: EdgeSink,
  ) {
    if (candidateSink !== sink || canScroll !== false || Math.sign(direction) !== initialDirection)
      edgeCandidate = false;
    if (!edgeCandidate || Math.abs(axisY) <= THOR_STICK_FLICK_THRESHOLD) return false;
    edgeCandidate = false;
    return true;
  },
};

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
  canScroll?(direction: "up" | "down"): boolean | "unknown";
  trapId?: string | null;
}
