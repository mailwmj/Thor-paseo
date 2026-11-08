import { create } from "zustand";

// THOR(approval-takeover): only the request displayed by the bottom host is read-only above.
interface ApprovalTakeoverSelection {
  identity: string | null;
  setIdentity: (identity: string | null) => void;
}
export const useApprovalTakeoverSelection = create<ApprovalTakeoverSelection>((set) => ({
  identity: null,
  setIdentity: (identity) => set({ identity }),
}));
