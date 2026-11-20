import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type PropsWithChildren,
} from "react";
import type { RefObject } from "react";
import type { FocusScrollRow, FocusScrollViewport } from "./focus-scroll";

/**
 * THOR(ux-11): the cursor's reveal for a scrolling region that lives on the far side of a portal.
 *
 * A list on the lower screen gets its surface's scroller as a prop (see
 * `components/sidebar/sidebar-row-focus.tsx`). A menu sheet cannot: its content is rendered by
 * `@gorhom/portal`, so the only thing the screen can put around it is the sheet's bridge — which
 * sits *above* the sheet's own `BottomSheetScrollView`, not beside it. A provided reveal is the
 * way across: the screen provides, the scroll view inside the sheet publishes its own, and a row
 * reads it for `scrollIntoView`.
 *
 * Both sides are optional. Without a provider the publishing hook is a no-op, so the sheet behaves
 * exactly as it does on the upper screen and on web.
 */

/** Scrolls the element the cursor landed on into the region, or leaves it alone if it is whole. */
export type FocusScrollReveal = (row: FocusScrollRow) => void;

/**
 * THOR(p2-33b): what the sheet's scroll view hands over, beyond the reveal a row needs.
 *
 * The lower screen's right stick scrolls the menu that is up, and the sheet's scroll view is the
 * only thing that can move it. It publishes the two things that takes: a relative step, and the box
 * it shows — the box is what decides where the cursor lands on the press after a stick scroll.
 * Both are optional, so a region that only reveals (anything on the upper screen) is unchanged.
 */
export interface FocusScrollRegion {
  reveal: FocusScrollReveal;
  scrollBy?: (deltaDp: number) => void;
  viewport?: () => FocusScrollViewport | null;
  // THOR(stick-edge-focus): measured scroll limits for the lower-screen stick.
  canScroll?: (direction: "up" | "down") => boolean | "unknown";
}

const FocusScrollRegionContext = createContext<RefObject<FocusScrollRegion | null> | null>(null);

/** Wraps a region that a row inside it will register with the cursor. */
export function FocusScrollRegionProvider({ children }: PropsWithChildren) {
  // THOR(p2-33b): a ref, not state: the region is read when a row takes the cursor or the stick
  // takes a step, both later than any render, and a value that changed identity would churn every
  // row that reads it.
  const region = useRef<FocusScrollRegion | null>(null);
  return (
    <FocusScrollRegionContext.Provider value={region}>{children}</FocusScrollRegionContext.Provider>
  );
}

/**
 * A scrolling region inside a provider hands over the reveal it can perform. Returns whether it did,
 * so a region can leave its scroll events unwired where nothing reads them.
 */
export function usePublishFocusScrollRegion(region: FocusScrollRegion): boolean {
  const regionRef = useContext(FocusScrollRegionContext);
  // THOR(p2-33b): the caller rebuilds this object on every render; the ref is written once per
  // change of the callbacks instead of on every render of the sheet.
  const { reveal, scrollBy, viewport, canScroll } = region;
  useEffect(() => {
    if (!regionRef) return;
    regionRef.current = { reveal, scrollBy, viewport, canScroll };
    return () => {
      if (regionRef.current?.reveal === reveal) regionRef.current = null;
    };
  }, [reveal, regionRef, scrollBy, viewport, canScroll]);
  return regionRef !== null;
}

/**
 * Whether something put a region around this subtree — the lower screen's sheet does, everywhere
 * else does not. A gate for behaviour that must not exist outside that screen.
 */
export function useFocusScrollRegionRegistered(): boolean {
  return useContext(FocusScrollRegionContext) !== null;
}

/** The reveal of the region the caller sits in, or `null` where no region provided one. */
export function useFocusScrollRegionReveal(): FocusScrollReveal | null {
  const regionRef = useContext(FocusScrollRegionContext);
  const read = useCallback<FocusScrollReveal>(
    (row) => {
      regionRef?.current?.reveal(row);
    },
    [regionRef],
  );
  return regionRef ? read : null;
}

/** THOR(p2-33b): the region itself, for a caller that drives it rather than reveals a row. */
export function useFocusScrollRegion(): RefObject<FocusScrollRegion | null> | null {
  return useContext(FocusScrollRegionContext);
}
