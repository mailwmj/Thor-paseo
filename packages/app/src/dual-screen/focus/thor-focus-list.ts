import { useCallback, useRef } from "react";
import type { ScrollView } from "react-native";
import type { LayoutChangeEvent } from "react-native";

/** The gap the cursor leaves above a row it scrolls to (card T-04). */
const SCROLL_MARGIN = 16;

/**
 * THOR(ux-v2): keeps a list's focused row in view (cards T-04, S-12).
 *
 * A page's rows hand the cursor `scrollIntoView`, but the rows only know their own offset inside the
 * content, so the page owns the scroll view and this remembers each row's offset. Scrolling stops at
 * the content's own bounds, which is why the offset is clamped rather than animated to.
 */
export function useThorFocusList() {
  const scrollRef = useRef<ScrollView | null>(null);
  const offsets = useRef(new Map<string, number>());

  const trackRow = useCallback((id: string, event: LayoutChangeEvent) => {
    offsets.current.set(id, event.nativeEvent.layout.y);
  }, []);

  const scrollTo = useCallback((id: string) => {
    const y = offsets.current.get(id);
    if (y === undefined) return;
    scrollRef.current?.scrollTo({ y: Math.max(0, y - SCROLL_MARGIN), animated: false });
  }, []);

  return { scrollRef, trackRow, scrollTo };
}
