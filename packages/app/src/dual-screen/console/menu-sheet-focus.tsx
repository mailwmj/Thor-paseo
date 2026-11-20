import { useCallback, useMemo, type ReactNode } from "react";
import { FocusSlotProvider, type FocusSlot } from "@/components/ui/focus-slot";
import {
  FocusScrollRegionProvider,
  useFocusScrollRegion,
  useFocusScrollRegionReveal,
} from "@/components/ui/focus-scroll-region";
import type { SheetContentBridge } from "@/components/ui/sheet-content-bridge";
import { ThorFocusRingLayer } from "../focus/thor-focus-ring";
import { useThorFocusTrapBridge } from "../focus/thor-focus-scope";
import { ThorFocusTarget } from "../focus/thor-focus-target";
import { useLowerScrollSink } from "../keys/lower-scroll-sink";

/**
 * THOR(ux-11): a menu sheet's rows are the lower screen's cursor while it is up.
 *
 * A menu on this screen is a bottom sheet, and its content renders on the far side of
 * `@gorhom/portal`, where none of this screen's providers exist (card R2-03 is the same problem for
 * the confirmation sheet). So the sheet's content comes back through `SheetContentBridge` wrapped
 * in two things:
 *
 * - a trap (`useThorFocusTrapBridge`), which is what makes the key table give this overlay the cross
 *   and A: a menu that holds the cursor is a card like any other. B keeps its own meaning — the
 *   overlay's close — because the trap does not take it;
 * - the row slot, so every `MenuItem` on the page is a stop the ring can be drawn on.
 *
 * The ring itself has to be drawn here too: the root layer lives behind the sheet, so it would draw
 * the ring under the panel (card R1-02).
 */

/** `theme.borderRadius.md`: a menu row's own corners, so the ring takes the row's shape. */
const MENU_ROW_RADIUS = 6;

/**
 * Rows register through the surface's slot.
 *
 * Card 2: the sheet's scroll view is upstream's, and this wrapper sits above it on the far side of
 * the portal, so a row past the sheet's fold is revealed by the scroll view's own published reveal
 * (see `components/ui/focus-scroll-region.tsx`). Without one — a sheet with no scroll view — the
 * row simply has no reveal, exactly as before.
 */
function useMenuRowFocusSlot(): FocusSlot {
  const reveal = useFocusScrollRegionReveal();
  return useCallback<FocusSlot>(
    (spec, node) => (
      <ThorFocusTarget
        focusId={spec.id}
        onActivate={spec.onActivate}
        disabled={spec.disabled}
        radius={MENU_ROW_RADIUS}
        scrollIntoView={reveal ?? undefined}
      >
        {node}
      </ThorFocusTarget>
    ),
    [reveal],
  );
}

/** The focus tree a menu sheet's content is rendered inside, on the far side of its portal. */
export function ThorMenuSheetFocus({
  active,
  children,
}: {
  /** Whether the sheet is on screen; a trap that outlived it would own every press. */
  active: boolean;
  children: ReactNode;
}) {
  return (
    <FocusScrollRegionProvider>
      <ThorMenuSheetRows active={active}>{children}</ThorMenuSheetRows>
      <ThorFocusRingLayer />
    </FocusScrollRegionProvider>
  );
}

/**
 * The rows, inside the region provider: the slot's `scrollIntoView` is the reveal the sheet's own
 * scroll view publishes into that provider, and a slot built above it would read `null` and leave
 * every row un-revealable (the cross could still land on a row past the fold, and the sheet would
 * not move).
 */
function ThorMenuSheetRows({ active, children }: { active: boolean; children: ReactNode }) {
  const trapBridge = useThorFocusTrapBridge(active);
  const slot = useMenuRowFocusSlot();
  useMenuSheetScrollSink(active, trapBridge.trapId);
  return <FocusSlotProvider slot={slot}>{trapBridge(children)}</FocusSlotProvider>;
}

/**
 * THOR(p2-33b): the right stick scrolls the menu while it is up, and the page under it does not.
 *
 * The sheet's scroll view is on the far side of the portal, so it publishes a step and its box
 * into the region the screen provides (`focus-scroll-region.tsx`); attaching here — inside that
 * provider, after the page's own sink — is what makes the menu the newest attachment, which is the
 * whole priority rule. A menu too short to scroll simply does not move, and the page behind it stays
 * where it is instead of scrolling for a thumb nobody can see.
 */
function useMenuSheetScrollSink(active: boolean, trapId: string | null) {
  const region = useFocusScrollRegion();
  const sink = useMemo(
    () => ({
      scrollBy: (deltaDp: number) => region?.current?.scrollBy?.(deltaDp),
      viewport: () => region?.current?.viewport?.() ?? null,
      canScroll: (direction: "up" | "down") => region?.current?.canScroll?.(direction) ?? "unknown",
      trapId,
    }),
    [region, trapId],
  );
  useLowerScrollSink(sink, active);
}

/**
 * What the lower screen registers with `SheetContentBridgeProvider`. A plain function, so the
 * provider's value never changes: the sheet asks it for a wrapper every time it renders.
 */
export const thorMenuSheetContentBridge: SheetContentBridge = (active, node) => (
  <ThorMenuSheetFocus active={active}>{node}</ThorMenuSheetFocus>
);
