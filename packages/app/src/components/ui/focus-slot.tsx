import { createContext, useContext, type ReactNode } from "react";

/**
 * THOR(ux-v2): how the lower screen wraps one element for its gamepad cursor (card S-12).
 *
 * The cards that own their own buttons and rows — the question card, the approval card, a usage
 * card — hand a node to this slot instead of importing anything from `dual-screen/`, so the upper
 * screen and the sidebar never pull that tree in. Without a slot the element is drawn as it is.
 *
 * `initial` marks the card's first stop: the cross lands there when the card takes the screen.
 * `shape` says how the element is drawn, so its ring can take the same corners (card R1-04).
 *
 * A card whose body scrolls hands the cursor three more things (card R1-03): where the scrolling
 * region is (`clipRegion`), how to reveal one of its rows (`scrollIntoView`), and that the row's
 * ring belongs to that region (`clipped`). The action bar adds the last two: `preferred` for the Ⓐ
 * action that shares its row with Ⓑ, and `disabled` for a button that is not a stop at all.
 */
export interface FocusSlotSpec {
  id: string;
  onActivate: () => void;
  initial?: boolean;
  /**
   * The element takes a share of its row (`flexGrow: 1`, `flexBasis: 0`). The wrapper has to take
   * that share too, or the row would size the wrapper to the label and the buttons inside it would
   * stop dividing the width between them.
   */
  stretch?: boolean;
  /** `pill` for an element drawn as a pill; the lower screen's ring is a pill too. */
  shape?: "rect" | "pill";
  /**
   * Runs when the cursor lands here, with the element's own measured rect (card R1-03): the card
   * scrolls its body so the whole element shows, 16dp either side, before the ring is drawn.
   */
  scrollIntoView?: (rect: { y: number; height: number }) => void;
  /** The element sits inside a region that scrolls, so its ring is clipped with it. */
  clipped?: boolean;
  /**
   * Wins against a sibling on the same row (card R1-03): the action bar's Ⓐ sits beside its Ⓑ, and
   * ↓ from the row above has to reach Ⓐ even when Ⓐ hangs further out on the right.
   */
  preferred?: boolean;
  /** Not a cursor stop — the cross skips it and A never presses it (a disabled button). */
  disabled?: boolean;
}

export interface FocusSlot {
  (spec: FocusSlotSpec, node: ReactNode): ReactNode;
  /**
   * Wraps a region whose contents scroll (card R1-03). The wrapper clips, and it is where the
   * cursor draws the rings of the rows inside it — a ring drawn by the root layer would land over
   * the action bar the rows scroll under.
   */
  clipRegion?: (node: ReactNode) => ReactNode;
}

/**
 * THOR(ux-11): the slot a surface provides for rows it does not draw itself.
 *
 * A menu sheet's rows are the engine's (`MenuItem`) and the lower screen still wraps them for its
 * cursor. Threading a `focusSlot` prop through every menu page would mean touching every page; the
 * surface that opens the sheet provides the slot here instead, and the rows pick it up. Without a
 * provider every row is drawn exactly as it was.
 */
const FocusSlotContext = createContext<FocusSlot | null>(null);

export function FocusSlotProvider({
  slot,
  children,
}: {
  slot: FocusSlot;
  children: ReactNode;
}): ReactNode {
  return <FocusSlotContext.Provider value={slot}>{children}</FocusSlotContext.Provider>;
}

/** The slot registered around this row, if any. */
export function useFocusSlot(): FocusSlot | undefined {
  return useContext(FocusSlotContext) ?? undefined;
}

/** THOR(ux-v2) S-12: the slot without a slot draws exactly what it drew before. */
export function wrapFocusSlot(
  focusSlot: FocusSlot | undefined,
  spec: FocusSlotSpec,
  node: ReactNode,
): ReactNode {
  return focusSlot ? focusSlot(spec, node) : node;
}

/** THOR(ux-v2/R1-03): a scrolling region is a plain view on a screen that has no cursor. */
export function wrapFocusClip(focusSlot: FocusSlot | undefined, node: ReactNode): ReactNode {
  return focusSlot?.clipRegion ? focusSlot.clipRegion(node) : node;
}
