import { useCallback, useRef } from "react";
import {
  clampScrollOffset,
  canScrollOffset,
  revealOffset,
  type FocusScrollRow,
  type FocusScrollViewport,
} from "@/components/ui/focus-scroll";
import type {
  SidebarScrollNode,
  SidebarScrollOffset,
  SidebarScrollRegion,
  SidebarScrollViewport,
} from "@/components/sidebar/sidebar-row-focus";
import { thorFocus } from "../focus/focus-store";

/**
 * THOR(ux-11): the shared sidebar list is this screen's scroller, so the cross's row has to be
 * scrolled into view here (B and C both left the ring able to stand on a row past the fold).
 *
 * Two halves: `scrollRegion` is handed to the list as a prop and it attaches it to whatever
 * `ScrollView` it drew; `viewportRef` is attached to this screen's own frame around the list, which
 * is the box the row has to fit into (the list's scroller is a gesture-handler wrapper, so what it
 * hands back for measuring is not the viewport). The arithmetic is upstream's own `revealOffset`,
 * the same one the "状态" tab uses.
 */
export function useConsoleListScroll(): {
  /** Attach to the box around the list: `ref` and the layout that follows it. */
  viewport: {
    ref: (node: SidebarScrollViewport | null) => void;
    onLayout: () => void;
  };
  scrollRegion: SidebarScrollRegion;
  /** `scrollIntoView` for the rows' cursor registration. */
  reveal: (row: FocusScrollRow) => void;
  /** THOR(p2-33b): one step of the right stick, in dp. */
  scrollBy: (deltaDp: number) => void;
  /** THOR(p2-33b): the box the list shows, in window coordinates. */
  viewportBox: () => FocusScrollViewport;
  canScroll: (direction: "up" | "down") => boolean | "unknown";
} {
  const node = useRef<SidebarScrollNode | null>(null);
  const frame = useRef<SidebarScrollViewport | null>(null);
  const viewport = useRef({ top: 0, height: 0, offset: 0 });
  // What the list's content is tall, for a step's clamp: the content-size event is the only source.
  const contentHeight = useRef<number | null>(null);

  const measure = useCallback(() => {
    frame.current?.measureInWindow((_x, y, _width, height) => {
      viewport.current.top = y;
      viewport.current.height = height;
    });
  }, []);

  const setNode = useCallback((next: SidebarScrollNode | null) => {
    node.current = next;
  }, []);

  const setFrame = useCallback(
    (next: SidebarScrollViewport | null) => {
      frame.current = next;
      // A page that mounts with the cross already on it has no layout pass left to measure.
      if (next) measure();
    },
    [measure],
  );

  const onScroll = useCallback((event: SidebarScrollOffset) => {
    viewport.current.offset = event.nativeEvent.contentOffset.y;
  }, []);

  // THOR(ux-11): a project collapsed or expanded under the ring. The rows have moved without a
  // press, so the box the row fits into is read again and every stop measures itself again — the
  // ring is then drawn on the row's new position instead of the one it left (`02-…` in the shots).
  // THOR(p2-33b): the height it carries is also the content's end, which a stick step clamps to.
  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeight.current = height;
      measure();
      thorFocus.remeasure();
    },
    [measure],
  );

  const reveal = useCallback((row: FocusScrollRow) => {
    const next = revealOffset(row, viewport.current);
    if (next === null) return;
    // Recorded before the scroll event arrives, so a second press in the same frame does not
    // scroll a second time from the old offset.
    viewport.current.offset = next;
    node.current?.scrollTo({ y: next, animated: false });
  }, []);

  /**
   * THOR(p2-33b): one step of the right stick, in dp. The step is clamped to the list's own ends
   * (`clampScrollOffset`), so a stick held at the bottom does not pile up steps the list never
   * made and the first step back moves.
   */
  const scrollBy = useCallback((deltaDp: number) => {
    if (contentHeight.current === null || viewport.current.height <= 0) return;
    const next = clampScrollOffset(
      viewport.current.offset + deltaDp,
      contentHeight.current,
      viewport.current.height,
    );
    viewport.current.offset = next;
    node.current?.scrollTo({ y: next, animated: false });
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

  /** The box the list shows, in window coordinates — what the next press reads. */
  const viewportBox = useCallback((): FocusScrollViewport => ({ ...viewport.current }), []);

  return {
    viewport: { ref: setFrame, onLayout: measure },
    scrollRegion: { setNode, onLayout: measure, onScroll, onContentSizeChange },
    reveal,
    scrollBy,
    canScroll,
    viewportBox,
  };
}
