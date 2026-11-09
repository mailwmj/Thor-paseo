import { createContext, useCallback, useContext, type ReactNode } from "react";
import { Keyboard } from "react-native";
import { useBottomSheetModal } from "@gorhom/bottom-sheet";
import { resetBottomConfirmDialogs } from "./bottom-confirm-dialog";

const PreemptContext = createContext<() => void>(() => {});

export function ApprovalPreemptionProvider({ children }: { children: ReactNode }) {
  const { dismissAll } = useBottomSheetModal();
  const preempt = useCallback(() => {
    resetBottomConfirmDialogs();
    dismissAll();
    Keyboard.dismiss();
  }, [dismissAll]);
  return <PreemptContext.Provider value={preempt}>{children}</PreemptContext.Provider>;
}

export function useApprovalPreemption() {
  return useContext(PreemptContext);
}
