import { useCallback, useEffect, useRef } from "react";
import { PixelRatio } from "react-native"; // THOR(stick-edge-focus): one physical pixel in dp.
import type { RefObject } from "react";
import type { ScrollView } from "react-native";
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollViewProps,
} from "react-native";

/**
 * THOR(ux-v2/R1-03): keeps the cursor's element wholly in view inside a scrolling region.
 *
 * A page that scrolls the cursor's stop into view has to show the *whole* element, with room above
 * and below it, or the ring is drawn half outside the region and over whatever the region ends at.
 * The old hook only aligned the row's top and only knew the row's own offset, so a row inside a
 * group scrolled to the wrong place and a tall row stayed cut off (the `ux2-focus` note's "只对齐
 * 行顶").
 *
 * The arithmetic is window-relative, which needs nothing from the caller: `useThorFocusable`
 * measures the element, and this measures the box the element has to fit into. Nothing here imports
 * the lower screen's focus tree — the question card lives upstream and receives `reveal` through
 * its focus slot — so this sits beside `focus-slot.ts`.
 */

/** The room the cursor leaves above and below an element it scrolls to. */
export const FOCUS_SCROLL_MARGIN = 16;

/** The element the cursor landed on, in window coordinates. */
export interface FocusScrollRow {
  y: number;
  height: number;
}

/** The box the element has to be visible in, and where that box is scrolled to. */
export interface FocusScrollViewport {
  /** The box's own top edge in window coordinates. */
  top: number;
  /** The box's height — the scrolling container's layout height, never the content's. */
  height: number;
  /** The current scroll offset. */
  offset: number;
  /**
   * Card R2-06: height at the bottom of the box the cursor may not use, because something is drawn
   * over it (the question card's fade). The visible region is the box minus this band.
   */
  bottomInset?: number;
}

/**
 * The offset that shows the whole row with `FOCUS_SCROLL_MARGIN` above and below it, or `null` when
 * it is visible already.
 *
 * A row taller than the box cannot show both margins: its top is aligned with the upper margin and
 * the rest is left to the user.
 */
/**
 * The offset a step may leave the region at: no further than the content's own end.
 *
 * A step that would run past either end scrolls nothing and reports nothing, so the region would
 * keep counting steps the screen never made — a stick pushed at the bottom would then need that
 * many steps back before the first one moved. Clamping the recorded offset to what the content can
 * actually show keeps the next step honest.
 *
 * A measured empty region clamps to zero. Callers wait for measurements before stepping.
 */
export function clampScrollOffset(
  offset: number,
  contentHeight: number,
  viewportHeight: number,
): number {
  if (viewportHeight <= 0) return Math.max(0, offset);
  return Math.min(Math.max(offset, 0), Math.max(0, contentHeight - viewportHeight));
}

// THOR(stick-edge-focus): distinguish an unmeasured region from a measured short one.
export function canScrollOffset(
  direction: "up" | "down",
  offset: number,
  contentHeight: number | null,
  viewportHeight: number,
): boolean | "unknown" {
  if (contentHeight === null || viewportHeight <= 0) return "unknown";
  const tolerance = 1 / PixelRatio.get();
  return direction === "up"
    ? offset > tolerance
    : offset < Math.max(0, contentHeight - viewportHeight) - tolerance;
}

export function revealOffset(row: FocusScrollRow, viewport: FocusScrollViewport): number | null {
  // Before the region has been laid out there is no fold to fit a row into.
  if (viewport.height <= 0) return null;
  const bottomInset = viewport.bottomInset ?? 0;
  const rowTop = row.y - viewport.top;
  const rowBottom = rowTop + row.height;
  const bottomLimit = viewport.height - bottomInset - FOCUS_SCROLL_MARGIN;
  if (rowTop >= FOCUS_SCROLL_MARGIN && rowBottom <= bottomLimit) return null;
  // A row that fits whole keeps both margins: it comes up to the lower margin when it is below the
  // fold. Anything else — a row above the fold, or one taller than the box — aligns its top.
  const fitsWhole = row.height + 2 * FOCUS_SCROLL_MARGIN <= viewport.height - bottomInset;
  const delta =
    fitsWhole && rowTop >= FOCUS_SCROLL_MARGIN
      ? rowBottom - bottomLimit
      : rowTop - FOCUS_SCROLL_MARGIN;
  return Math.max(0, viewport.offset + delta);
}

/**
 * The scrolling region's side of the cursor: the ref and props for its `ScrollView`, and the
 * `reveal` to hand to `useThorFocusable` as `scrollIntoView`.
 *
 * The order matters on screen: the scroll lands before the ring is drawn, which is why the store
 * re-measures every stop after asking for a reveal.
 */
export function useFocusScroll(options: { bottomInset?: number } = {}): {
  scrollRef: RefObject<ScrollView | null>;
  scrollProps: Pick<ScrollViewProps, "onLayout" | "onScroll" | "onContentSizeChange">;
  reveal: (row: FocusScrollRow) => void;
  /** Back to the region's first line, for a host whose content changed under it. */
  scrollToTop: () => void;
  /**
   * THOR(p2-33b): one step of the right stick, in dp.
   *
   * The step lands on the offset the region holds — the last scroll event's, or the one the step
   * before it recorded — clamped to the content's ends (`clampScrollOffset`), so a stick held at
   * the bottom of a page does not pile up steps the screen never made.
   */
  scrollBy: (deltaDp: number) => void;
  /** THOR(p2-33b): the box this region scrolls in, in window coordinates — what a press reads. */
  viewport: () => FocusScrollViewport;
  canScroll: (direction: "up" | "down") => boolean | "unknown";
} {
  const scrollRef = useRef<ScrollView | null>(null);
  // What the region's content is tall, for a step's clamp: a scroll view knows it from its own
  // content-size event, and nothing else in the app does.
  const contentHeight = useRef<number | null>(null);
  const bottomInset = options.bottomInset ?? 0;
  const viewport = useRef<FocusScrollViewport>({
    top: 0,
    height: 0,
    offset: 0,
    bottomInset,
  });
  // Kept current without re-creating the callbacks: a host may change the band it cannot use (the
  // question card's fade comes and goes with the body's overflow).
  useEffect(() => {
    viewport.current.bottomInset = bottomInset;
  }, [bottomInset]);

  const measureViewport = useCallback(() => {
    // `measureInWindow` is what makes the row's own window rect comparable; the layout event only
    // carries the height, and the box does not move while it is on screen.
    scrollRef.current?.getNativeScrollRef()?.measureInWindow((_x, y, _width, height) => {
      viewport.current.top = y;
      viewport.current.height = height;
    });
  }, []);

  const onLayout = useCallback(
    (_event: LayoutChangeEvent) => {
      measureViewport();
    },
    [measureViewport],
  );

  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    viewport.current.offset = event.nativeEvent.contentOffset.y;
  }, []);

  const onContentSizeChange = useCallback((_width: number, height: number) => {
    contentHeight.current = height;
  }, []);

  const reveal = useCallback((row: FocusScrollRow) => {
    const next = revealOffset(row, viewport.current);
    if (next === null) return;
    // Recorded before the scroll event arrives, so a second press in the same frame does not
    // scroll a second time from the old offset.
    viewport.current.offset = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
  }, []);

  const scrollToTop = useCallback(() => {
    viewport.current.offset = 0;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, []);

  // THOR(p2-33b): one step of the right stick, on the offset the region already holds.
  const scrollBy = useCallback((deltaDp: number) => {
    // THOR(stick-edge-focus): do not accumulate offsets before dimensions are known.
    if (contentHeight.current === null || viewport.current.height <= 0) return;
    const next = clampScrollOffset(
      viewport.current.offset + deltaDp,
      contentHeight.current,
      viewport.current.height,
    );
    // Recorded before the scroll event arrives, so a second step in the same frame does not start
    // from an offset the screen has already left (the same reason `reveal` does it).
    viewport.current.offset = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
  }, []);

  const canScroll = useCallback(
    (direction: "up" | "down") =>
      canScrollOffset(
        direction,
        viewport.current.offset,
        contentHeight.current,
        viewport.current.height,
      ),
    [],
  );

  const viewportBox = useCallback((): FocusScrollViewport => ({ ...viewport.current }), []);

  // THOR(p2-33b): `scrollBy` and `viewport` are the stick's two halves of this hook — one step, and
  // the box a press after it lands in.
  return {
    scrollRef,
    scrollProps: { onLayout, onScroll, onContentSizeChange },
    reveal,
    scrollToTop,
    scrollBy,
    canScroll,
    viewport: viewportBox,
  };
}
