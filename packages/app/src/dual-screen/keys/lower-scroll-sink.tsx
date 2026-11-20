import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { ScrollView, type ScrollViewProps } from "react-native";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useFocusScroll, type FocusScrollRow } from "@/components/ui/focus-scroll";
import { useFloatingPanelLowerSurface } from "@/components/ui/floating-panel-portal";
import { thorFocus } from "../focus/focus-store";
import { lowerScroll, type ThorLowerScrollSink } from "./lower-scroll";
import { readThorKeyContext } from "./press-context";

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
    let movedFocusScope = false;
    const mayUpdateFocus = () => {
      const trapId = thorFocus.activeTrapId();
      return trapId === null || trapId === latestSink.current.trapId;
    };
    const attachment = {
      edgeState: (direction: "up" | "down") => {
        if (!mayUpdateFocus() || readThorKeyContext().keyboardVisible) return "unknown" as const;
        return latestSink.current.canScroll?.(direction) ?? "unknown";
      },
      scrollBy: (deltaDp: number, axisY?: number) => {
        const direction = deltaDp < 0 ? "up" : "down";
        const canScroll = latestSink.current.canScroll?.(direction) ?? "unknown";
        const mayMove = mayUpdateFocus() && !readThorKeyContext().keyboardVisible;
        const edgeOpportunity = lowerScroll.takeEdgeOpportunity(
          deltaDp,
          axisY ?? 0,
          mayMove ? canScroll : "unknown",
          attachment,
        );
        if (canScroll === "unknown") return;
        if (!canScroll) {
          if (edgeOpportunity) {
            thorFocus.move(direction);
          }
          return;
        }
        latestSink.current.scrollBy(deltaDp);
        if (!mayUpdateFocus()) return;
        movedFocusScope = true;
        thorFocus.remeasure();
        thorFocus.stickScrolled(latestSink.current.viewport?.() ?? null, deltaDp);
      },
      begin: () => latestSink.current.begin?.(),
      end: () => {
        latestSink.current.end?.();
        if (movedFocusScope && mayUpdateFocus()) thorFocus.remeasure();
        movedFocusScope = false;
      },
    };
    return lowerScroll.attach(attachment);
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
  const { scrollRef, scrollProps, reveal, scrollBy, viewport, canScroll } = useFocusScroll();
  const sink = useMemo<ThorLowerScrollSink>(
    () => ({ scrollBy, viewport, canScroll }),
    [scrollBy, viewport, canScroll],
  );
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
