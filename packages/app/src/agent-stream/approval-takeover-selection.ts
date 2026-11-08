import { create } from "zustand";

// THOR(approval-takeover): only the request displayed by the bottom host is read-only above.
interface ApprovalTakeoverSelection {
  identity: string | null;
  userNavigationRevision: number;
  recordUserNavigation: () => void;
  setIdentity: (identity: string | null) => void;
}
export const useApprovalTakeoverSelection = create<ApprovalTakeoverSelection>((set) => ({
  identity: null,
  userNavigationRevision: 0,
  recordUserNavigation: () =>
    set((state) => ({ userNavigationRevision: state.userNavigationRevision + 1 })),
  setIdentity: (identity) => set({ identity }),
}));
