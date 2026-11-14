import { useEffect, useRef } from "react";
import { useFloatingPanelLowerSurface } from "@/components/ui/floating-panel-portal";
import { upperScroll } from "./upper-scroll";
import type { ThorStickScrollSink } from "./stick-scroll-driver";

/**
 * THOR(p2-33): one upper-screen surface asks to be scrolled by the left stick (card P2-14b).
 *
 * Attached only while the surface is the upper screen's visible tab: every mounted tab keeps its
 * content alive behind `RetainedPanel`, so without the `active` half a background tab that mounted
 * later would take the stick from the tab the user is looking at. Switching back to a tab attaches
 * it again, which is what makes it the newest attachment — the driver scrolls the newest one.
 *
 * The lower screen renders some of the same surfaces (its conversation page is the upstream
 * timeline), and it is a separate React root, so `active` alone cannot tell them apart: the lower
 * root is the only one that sets the lower-surface flag, and its surfaces never attach.
 *
 * A surface's callbacks may be rebuilt on any render; the attachment keeps reading the newest ones
 * instead of re-attaching every frame.
 */
export function useUpperScrollSink(sink: ThorStickScrollSink, active: boolean): void {
  const lowerSurface = useFloatingPanelLowerSurface();
  const latestSink = useRef(sink);
  useEffect(() => {
    latestSink.current = sink;
  }, [sink]);
  const attached = active && !lowerSurface;
  useEffect(() => {
    if (!attached) return undefined;
    return upperScroll.attach({
      scrollBy: (deltaDp) => latestSink.current.scrollBy(deltaDp),
      begin: () => latestSink.current.begin?.(),
      end: () => latestSink.current.end?.(),
    });
  }, [attached]);
}
