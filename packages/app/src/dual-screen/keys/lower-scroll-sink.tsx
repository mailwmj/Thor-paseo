import { useEffect, useMemo, useRef } from "react";
import { ScrollView, type ScrollViewProps } from "react-native";
import { useFocusScroll } from "@/components/ui/focus-scroll";
import { useFloatingPanelLowerSurface } from "@/components/ui/floating-panel-portal";
import { thorFocus } from "../focus/focus-store";
import { lowerScroll, type ThorLowerScrollSink } from "./lower-scroll";

/**
 * THOR(p2-33b): one lower-screen surface asks to be scrolled by the right stick.
 *
 * The mirror of `useUpperScrollSink`, with two differences that come from what is on this screen:
 *
 * - Only the lower root's tree attaches. The upper screen renders several of the same surfaces
 *   (the conversation timeline, the shared sidebar list), and it is a separate React root, so the
 *   lower-surface flag is what tells them apart.
 * - Every step hides the focus ring and hands the store the box the content moved in. The ring is a
 *   position, and the stick scrolls the content out from under it; the next press lands on the first
 *   stop the box shows instead (`focus-store.ts`).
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
    return lowerScroll.attach({
      scrollBy: (deltaDp) => {
        thorFocus.stickScrolled(latestSink.current.viewport?.() ?? null);
        latestSink.current.scrollBy(deltaDp);
      },
      begin: () => latestSink.current.begin?.(),
      end: () => {
        latestSink.current.end?.();
        // The rows moved without a press, so the rects the cursor holds point at where they used to
        // be. This is the same run a press asks for, and the next press reads its result.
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
export function LowerScrollView({ children, ...props }: ScrollViewProps) {
  const { scrollRef, scrollProps, scrollBy, viewport } = useFocusScroll();
  const sink = useMemo<ThorLowerScrollSink>(() => ({ scrollBy, viewport }), [scrollBy, viewport]);
  useLowerScrollSink(sink, true);
  return (
    <ScrollView ref={scrollRef} {...props} {...scrollProps}>
      {children}
    </ScrollView>
  );
}
