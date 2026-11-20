import { isStickScrollable, stickScrollStep } from "./stick-scroll";

/**
 * THOR(stick-scroll-driver): what a stick reading does to a screen — where the scroll goes, and how
 * long it lasts. One factory, one instance per screen (`upper-scroll.ts`, `lower-scroll.ts`), because
 * both screens have the same stick behind them and only the permission differs.
 *
 * `stick-scroll.ts` says how fast a stick reading scrolls; this file says where the scroll goes and
 * how long it lasts:
 *
 * - **Where.** A screen's visible content is the only thing that can scroll it. Content attaches a
 *   sink while it is mounted; the newest attachment is the one the stick moves, because the tab or
 *   the sheet the user just opened mounts last.
 * - **How long.** A pad only reports a stick while it moves, so "held" and "released" would look
 *   alike if the last reading decided it. Native therefore repeats the current reading while the
 *   stick is off centre (see the card's SUMMARY for the native half), and a stream that goes quiet
 *   is treated as released: the scroll stops instead of running away with the screen.
 *
 * The permission to scroll at all is the key table's, re-read every frame: an approval card
 * appearing under a held stick stops the scroll where it is.
 */

/** One frame of scrolling, in dp; positive scrolls towards newer content. */
export interface ThorStickScrollSink {
  scrollBy(deltaDp: number, axisY?: number): void;
  /**
   * The stick took the viewport, before the gesture's first step. A surface that follows its end
   * (`agent-stream`) has to stop following here, exactly as it does at the start of a drag; a
   * surface that only scrolls has nothing to do.
   */
  begin?(): void;
  /**
   * The gesture is over: the stick was let go, the readings stopped, a card arrived, or the surface
   * went away. `begin` before every gesture gets exactly one `end`.
   */
  end?(): void;
}

/** How often a held stick is turned into a scroll step — one step per frame. */
export const THOR_STICK_TICK_MS = 16;

/**
 * Silence longer than this means the stick is no longer held. Native repeats a held reading every
 * ~50ms, so a gap this wide is a lost release or a lost window, not a steady thumb.
 */
export const THOR_STICK_STALE_MS = 250;

export interface ThorStickScrollDeps {
  /** The clock the stale and elapsed-time arithmetic reads; injected so a test can drive it. */
  now(): number;
  /** The key table's permission, read at publish time and again on every frame. */
  canScroll(): boolean;
  onStop?(): void;
}

export function createStickScrollDriver(deps: ThorStickScrollDeps) {
  /** Attachments in mount order; the last one is the focused pane's content. */
  const sinks: ThorStickScrollSink[] = [];
  let timer: ReturnType<typeof setInterval> | null = null;
  /** The most recent reading, and when it arrived. */
  let axisY = 0;
  let lastReadingAt = 0;
  let lastTickAt = 0;
  /** The sink this gesture is scrolling; it holds the gesture's one open `begin`. */
  let gestureSink: ThorStickScrollSink | null = null;

  function endGesture() {
    const sink = gestureSink;
    gestureSink = null;
    sink?.end?.();
  }

  function stop() {
    deps.onStop?.();
    axisY = 0;
    endGesture();
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
  }

  function tick() {
    const now = deps.now();
    const elapsedMs = now - lastTickAt;
    lastTickAt = now;
    if (!deps.canScroll() || now - lastReadingAt > THOR_STICK_STALE_MS) {
      stop();
      return;
    }
    const sink = sinks.at(-1);
    if (!sink) return;
    const deltaDp = stickScrollStep(axisY, elapsedMs);
    if (deltaDp === 0) return;
    // The focused tab can change under a held stick; the previous surface's gesture ends where its
    // scrolling does, and the new one starts its own.
    if (gestureSink !== sink) {
      endGesture();
      gestureSink = sink;
      sink.begin?.();
    }
    sink.scrollBy(deltaDp, axisY);
  }

  return {
    /**
     * Content of the upper screen's focused tab: one sink, attached while it is on screen. The
     * returned function detaches this attachment, and only this one.
     */
    attach(sink: ThorStickScrollSink): () => void {
      sinks.push(sink);
      return () => {
        // A surface that scrolls away mid-gesture hands the gesture back before it goes.
        if (gestureSink === sink) endGesture();
        const index = sinks.lastIndexOf(sink);
        if (index >= 0) sinks.splice(index, 1);
      };
    },

    /** One reading from the pad. A reading at rest — or one that is not allowed to scroll — stops. */
    publish(nextAxisY: number) {
      if (!deps.canScroll() || !isStickScrollable(nextAxisY)) {
        stop();
        return;
      }
      axisY = nextAxisY;
      lastReadingAt = deps.now();
      if (timer !== null) return;
      lastTickAt = lastReadingAt;
      timer = setInterval(tick, THOR_STICK_TICK_MS);
    },
  };
}
