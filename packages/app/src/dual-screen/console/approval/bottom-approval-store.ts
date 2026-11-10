import { create } from "zustand";
import type { ApprovalQueueItem } from "./approval-takeover-model";

/** The request the lower screen shows, and where it sits in the arrival queue ("1/2"). */
export interface BottomApproval {
  item: ApprovalQueueItem;
  position: number;
  total: number;
}

interface BottomApprovalStoreState {
  current: BottomApproval | null;
  publish: (current: BottomApproval | null) => void;
}

/**
 * THOR(approval-takeover): the controller that walks the queue and the conversation page that
 * renders the card are different trees (the page is the shell's content, the controller a sibling),
 * so the card passes through this store instead of through props. Publishing an unchanged card
 * leaves the state object as it is, so subscribers do not re-render.
 */
export const useBottomApprovalStore = create<BottomApprovalStoreState>((set) => ({
  current: null,
  publish: (current) =>
    set((previous) => (sameApproval(previous.current, current) ? previous : { current })),
}));

function sameApproval(left: BottomApproval | null, right: BottomApproval | null): boolean {
  if (!left || !right) return left === right;
  return left.item === right.item && left.position === right.position && left.total === right.total;
}

/**
 * THOR(compact-actions): whether any request card is up on the lower screen. The dock asks before
 * it draws its full chrome: while a card owns the page, the input area is one line tall.
 */
export function useRequestCardShowing(): boolean {
  return useBottomApprovalStore((state) => state.current !== null);
}
