import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { ScrollView, type ScrollViewProps } from "react-native";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useFocusScroll, type FocusScrollRow } from "@/components/ui/focus-scroll";
import { useFloatingPanelLowerSurface } from "@/components/ui/floating-panel-portal";
import { thorFocus } from "../focus/focus-store";
import { lowerScroll, type ThorLowerScrollSink } from "./lower-scroll";
import { readThorKeyContext } from "./press-context";
import { THOR_STICK_FLICK_THRESHOLD } from "./stick-deflection";

/**
 * THOR(p2-34a): one lower-screen surface asks to be scrolled by the right stick.
 *
 * The mirror of `useUpperScrollSink`, with two differences that come from what is on this screen:
 *
 * - Only the lower root's tree attaches. The upper screen renders several of the same surfaces
 *   (the conversation timeline, the shared sidebar list), and it is a separate React root, so the
 *   lower-surface flag is what tells them apart.
 * - Every step scrolls first, remeasures moved stops, and tells the focus store the post-scroll
 *   viewport and delta direction so the ring stays visible on screen on a completely visible stop
 *   (`focus-store.ts`).
 *
 * A surface's callbacks may be rebuilt on any render; the attachment keeps reading the newest ones
 * instead of re-attaching every frame.
 */
export function useLowerScrollSink(sink: ThorLowerScrollSink, active: boolean): void {
  const lowerSurface = useFloatingPanelLowerSurface();
  const latestSink = useRef(sink);
  useEffect(() => {
    latestSink.current = sink;
  }, [sink]);
  const attached = active && lowerSurface;
  useEffect(() => {
    if (!attached) return undefined;
    let edgeFired = false;
    return lowerScroll.attach({
      scrollBy: (deltaDp, axisY) => {
        // Scroll before evaluating focus so `viewport()` reflects the post-scroll offset, and
        // remeasure each tick so the visible ring stays on screen as rows move (THOR(p2-34a)).
        const before = latestSink.current.viewport?.();
        latestSink.current.scrollBy(deltaDp, axisY);
        const after = latestSink.current.viewport?.();
        if (before && after && before.height > 0 && before.offset === after.offset) {
          const context = readThorKeyContext();
          if (
            !edgeFired &&
            Math.abs(axisY ?? 0) > THOR_STICK_FLICK_THRESHOLD &&
            (!context.focusTrapActive || latestSink.current.ownsFocusTrap)
          ) {
            edgeFired = true;
            thorFocus.move(deltaDp < 0 ? "up" : "down");
          }
          return;
        }
        thorFocus.remeasure();
        thorFocus.stickScrolled(latestSink.current.viewport?.() ?? null, deltaDp);
      },
      begin: () => latestSink.current.begin?.(),
      end: () => {
        edgeFired = false;
        latestSink.current.end?.();
        // The rows moved without a press, so the rects the cursor holds point at where they used to
        // be. Re-measure once released so any trailing frame catches its settled bounds.
        thorFocus.remeasure();
      },
    });
  }, [attached]);
}

/**
 * A lower-screen `ScrollView` the right stick scrolls.
 *
 * The page scrollers that have no cursor region of their own use this instead of a bare
 * `ScrollView`: it owns the ref, the offset the stick steps from, and the box the ring lands in, so
 * a page does not repeat any of that. A region that already measures itself (the status page's
 * `useFocusScroll`, the projects list, a sheet's scroll view) attaches its own sink instead.
 */
const LowerScrollRevealContext = createContext<((row: FocusScrollRow) => void) | null>(null);

/**
 * THOR(p2-34a): rows rendered inside `LowerScrollView` read this so moving the D-pad onto an
 * off-screen row reveals it into the viewport, matching `status-tab.tsx`.
 */
export function useLowerScrollReveal(): ((row: FocusScrollRow) => void) | undefined {
  return useContext(LowerScrollRevealContext) ?? undefined;
}

/**
 * `ScrollView` for a lower-screen page whose scroll view is owned here rather than inside a custom
 * controller (`status-tab`, `console-workspaces-tab`): gives both stick scrolling and D-pad row reveal.
 */
export function LowerScrollView({ children, ...props }: ScrollViewProps) {
  const { scrollRef, scrollProps, reveal, scrollBy, viewport } = useFocusScroll();
  const sink = useMemo<ThorLowerScrollSink>(() => ({ scrollBy, viewport }), [scrollBy, viewport]);
  const active = useRetainedPanelActive();
  useLowerScrollSink(sink, active);
  return (
    <LowerScrollRevealContext.Provider value={reveal}>
      <ScrollView ref={scrollRef} {...props} {...scrollProps}>
        {children}
      </ScrollView>
    </LowerScrollRevealContext.Provider>
  );
}
