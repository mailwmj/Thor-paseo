import { useCallback, useRef } from "react";
import { revealOffset, type FocusScrollRow } from "@/components/ui/focus-scroll";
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
} {
  const node = useRef<SidebarScrollNode | null>(null);
  const frame = useRef<SidebarScrollViewport | null>(null);
  const viewport = useRef({ top: 0, height: 0, offset: 0 });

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
  const onContentSizeChange = useCallback(() => {
    measure();
    thorFocus.remeasure();
  }, [measure]);

  const reveal = useCallback((row: FocusScrollRow) => {
    const next = revealOffset(row, viewport.current);
    if (next === null) return;
    // Recorded before the scroll event arrives, so a second press in the same frame does not
    // scroll a second time from the old offset.
    viewport.current.offset = next;
    node.current?.scrollTo({ y: next, animated: false });
  }, []);

  return {
    viewport: { ref: setFrame, onLayout: measure },
    scrollRegion: { setNode, onLayout: measure, onScroll, onContentSizeChange },
    reveal,
  };
}
