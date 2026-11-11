import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  type PropsWithChildren,
} from "react";
import type { RefObject } from "react";
import type { FocusScrollRow } from "./focus-scroll";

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

const FocusScrollRegionContext = createContext<RefObject<FocusScrollReveal | null> | null>(null);

/** Wraps a region that a row inside it will register with the cursor. */
export function FocusScrollRegionProvider({ children }: PropsWithChildren) {
  // A ref, not state: the reveal is read when a row takes the cursor, which is later than any
  // render, and a value that changed identity would churn every row that reads it.
  const reveal = useRef<FocusScrollReveal | null>(null);
  return (
    <FocusScrollRegionContext.Provider value={reveal}>{children}</FocusScrollRegionContext.Provider>
  );
}

/**
 * A scrolling region inside a provider hands over the reveal it can perform. Returns whether it did,
 * so a region can leave its scroll events unwired where nothing reads them.
 */
export function usePublishFocusScrollRegion(reveal: FocusScrollReveal): boolean {
  const revealRef = useContext(FocusScrollRegionContext);
  useEffect(() => {
    if (!revealRef) return;
    revealRef.current = reveal;
    return () => {
      if (revealRef.current === reveal) revealRef.current = null;
    };
  }, [reveal, revealRef]);
  return revealRef !== null;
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
  const revealRef = useContext(FocusScrollRegionContext);
  const read = useCallback<FocusScrollReveal>(
    (row) => {
      revealRef?.current?.(row);
    },
    [revealRef],
  );
  return revealRef ? read : null;
}
