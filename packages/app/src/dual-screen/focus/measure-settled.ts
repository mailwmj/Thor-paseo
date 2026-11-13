import type { ThorFocusRect } from "./focus-geometry";

/**
 * THOR(ux-v2) card R2-03: the ring has to be drawn from coordinates read after the panel stopped.
 *
 * A sheet's panel rises after it mounts (gorhom's Android animation is a 250ms timing), and
 * `measureInWindow` reports the position in flight. The ring is placed at `element rect − layer
 * origin`, and the two are read on different frames, so a rect can be off by however much panel is
 * still left to travel.
 *
 * (Screenshot 27e's ring beside the title turned out *not* to be that: it was the page's own "提交"
 * button measured correctly behind the sheet — the trap inside the sheet had no stops at all. See
 * `useThorFocusTrapBridge`. The loop below is kept because it still holds the invariant it was
 * written for: the element's rect and the layer's origin come from the same instant.)
 *
 * So a read is not one measurement but a run of them, until the number stops changing:
 *
 * - the panel is still rising: every frame differs, keep reading;
 * - the panel has stopped: consecutive readings agree, stop.
 *
 * Two equal readings on their own are not trusted (a panel can be quiet for a frame before it
 * starts), hence `MIN_READINGS`; `MAX_READINGS` is the ceiling for a host that never settles. The
 * last value handed to `onRect` is the settled one, which is what the ring is drawn from.
 */
const MIN_READINGS = 6;
const MAX_READINGS = 30;
const STABLE_READINGS = 2;

export function sameFocusRect(a: ThorFocusRect, b: ThorFocusRect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}

/**
 * Measures on every frame until two readings agree (or `MAX_READINGS` is reached). Returns the
 * function that stops the run, for an element that lost the cursor or a layer that unmounted.
 *
 * `onRect` is only told about a reading that differs from the one before it: a host that is not
 * moving would otherwise publish the same corner again on every frame of the run.
 */
export function measureRectUntilSettled(
  measure: (report: (rect: ThorFocusRect) => void) => void,
  onRect: (rect: ThorFocusRect) => void,
): () => void {
  let frame: number | null = null;
  let previous: ThorFocusRect | null = null;
  let stableReadings = 0;
  let readings = 0;
  let stopped = false;

  const stop = () => {
    stopped = true;
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  };

  const step = () => {
    frame = null;
    measure((rect) => {
      if (stopped) return;
      readings += 1;
      const moved = previous === null || !sameFocusRect(previous, rect);
      stableReadings = moved ? 0 : stableReadings + 1;
      previous = rect;
      if (moved) onRect(rect);
      if (
        readings >= MAX_READINGS ||
        (stableReadings >= STABLE_READINGS && readings >= MIN_READINGS)
      ) {
        stop();
        return;
      }
      frame = requestAnimationFrame(step);
    });
  };

  frame = requestAnimationFrame(step);
  return stop;
}
