import { createContext, useContext } from "react";

/**
 * The lower surface's open overlays, for the sheet and menu primitives that own them.
 *
 * A sheet, a menu or a combobox keeps its open state to itself, so nothing outside it can close it.
 * This is the one registry they join, and the approval takeover is the only thing that drains it:
 * a sheet presented after the approval card would sit in front of it while the upper screen already
 * belongs to the takeover.
 *
 * THOR(approval-takeover): only the lower root provides this, so a takeover closes overlays on the
 * surface it owns and never the upper screen's. It sits here rather than under `src/dual-screen/`
 * because the sheet and menu primitives are upstream files; they may not import that directory, and
 * resolving `null` with no provider is the whole switch-off behaviour.
 */
export interface ApprovalOverlayPreemption {
  /** Registers one open overlay. Returns its own unregister. */
  register: (dismiss: () => void) => () => void;
}

export const ApprovalOverlayPreemptionContext = createContext<ApprovalOverlayPreemption | null>(
  null,
);

/** `null` on the upper screen and in ordinary builds, where nothing preempts overlays. */
export function useApprovalOverlayPreemption(): ApprovalOverlayPreemption | null {
  return useContext(ApprovalOverlayPreemptionContext);
}
