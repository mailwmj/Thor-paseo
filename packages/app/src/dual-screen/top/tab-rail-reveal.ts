import { useEffect, type RefObject } from "react";
import type { ScrollView } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { dualLog } from "../dual-screen-connection";

/**
 * UX-11 §A-1: where the upper tab rail has to be scrolled to so the selected chip is fully on it,
 * or `null` when it already is.
 *
 * The rail does not scroll on its own: a wide workspace lays its chips out edge to edge, and the
 * lower screen's "↑ 上屏打开" can select the last of them, which then sits half past the right edge
 * with nothing on screen saying which tab the content belongs to. Pure arithmetic, so the reveal
 * can be pinned down without rendering the rail.
 */
export function resolveActiveTabScrollOffset(input: {
  /** Widths of every chip in rail order, as the rail laid them out. */
  tabWidths: readonly number[];
  activeIndex: number;
  /** The rail's own horizontal padding, before the first chip and after the last. */
  rowPadding: number;
  /** Space between two chips. */
  gap: number;
  viewportWidth: number;
  offset: number;
}): number | null {
  const { tabWidths, activeIndex, rowPadding, gap, viewportWidth, offset } = input;
  const activeWidth = tabWidths[activeIndex];
  if (activeWidth === undefined || viewportWidth <= 0 || tabWidths.length === 0) {
    return null;
  }
  let chipStart = rowPadding;
  for (let index = 0; index < activeIndex; index += 1) {
    chipStart += tabWidths[index] + gap;
  }
  const chipEnd = chipStart + activeWidth;
  const contentWidth =
    rowPadding * 2 +
    tabWidths.reduce((total, width) => total + width, 0) +
    gap * (tabWidths.length - 1);
  // Never past the end: a chip narrower than the viewport ends flush with the right padding.
  const lastOffset = Math.max(0, contentWidth - viewportWidth);
  if (chipStart < offset) {
    return Math.min(lastOffset, Math.max(0, chipStart - rowPadding));
  }
  if (chipEnd > offset + viewportWidth) {
    return Math.min(lastOffset, Math.max(0, chipEnd + rowPadding - viewportWidth));
  }
  return null;
}

/**
 * Scrolls the rail when the selection moves, and only then: a user who panned the rail to read
 * another chip is left where they put it, because the offset is unchanged.
 */
export function useTabRailReveal(input: {
  enabled: boolean;
  scrollRef: RefObject<ScrollView | null>;
  activeIndex: number;
  tabWidths: readonly number[];
  rowPadding: number;
  gap: number;
  /** The rail's live geometry, measured by the scroll view itself. */
  rail: { offset: SharedValue<number>; viewportWidth: SharedValue<number> };
}): void {
  const { enabled, scrollRef, activeIndex, tabWidths, rowPadding, gap, rail } = input;
  // The widths change identity on every layout pass; only a real change may re-run the reveal.
  const widthsKey = tabWidths.join(",");
  useEffect(() => {
    if (!enabled || activeIndex < 0) return;
    const target = resolveActiveTabScrollOffset({
      tabWidths,
      activeIndex,
      rowPadding,
      gap,
      viewportWidth: rail.viewportWidth.value,
      offset: rail.offset.value,
    });
    if (target === null) return;
    scrollRef.current?.scrollTo({ x: target, animated: false });
    dualLog(`tab rail reveal index=${activeIndex} offset=${Math.round(target)}`);
    // `widthsKey` is the identity of `tabWidths`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, activeIndex, widthsKey, rowPadding, gap, rail, scrollRef]);
}
