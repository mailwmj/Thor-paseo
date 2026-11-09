import type { ReactNode } from "react";

/**
 * THOR(ux-v2): how the lower screen wraps one element for its gamepad cursor (card S-12).
 *
 * The cards that own their own buttons and rows — the question card, the approval card, a usage
 * card — hand a node to this slot instead of importing anything from `dual-screen/`, so the upper
 * screen and the sidebar never pull that tree in. Without a slot the element is drawn as it is.
 *
 * `initial` marks the card's first stop: the cross lands there when the card takes the screen.
 * `shape` says how the element is drawn, so its ring can take the same corners (card R1-04).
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
}

export type FocusSlot = (spec: FocusSlotSpec, node: ReactNode) => ReactNode;

/** THOR(ux-v2) S-12: the slot without a slot draws exactly what it drew before. */
export function wrapFocusSlot(
  focusSlot: FocusSlot | undefined,
  spec: FocusSlotSpec,
  node: ReactNode,
): ReactNode {
  return focusSlot ? focusSlot(spec, node) : node;
}
