import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { persist, type StateStorage } from "zustand/middleware";
import { z } from "zod";
import { createValidatedPersistStorage } from "@/storage/validated-persist-storage";
import {
  PadBindingsSchema,
  assignPadAction,
  resetPadAction,
  resetAllPadBindings,
  type AssignableKey,
  type PadActionId,
  type PadBindings,
  type PadBindingResult,
} from "./pad-bindings";

export interface PadBindingState {
  bindings: PadBindings;
  setSwapAB(swapAB: boolean): void;
  assignAction(action: PadActionId, key: AssignableKey | null): PadBindingResult;
  resetAction(action: PadActionId): PadBindingResult;
  resetAll(): void;
}

const PersistedStateSchema = z.strictObject({ bindings: PadBindingsSchema });

export function createPadBindingStore(storage: StateStorage) {
  return create<PadBindingState>()(
    persist(
      (set, get) => ({
        bindings: resetAllPadBindings(),
        setSwapAB: (swapAB) => set((state) => ({ bindings: { ...state.bindings, swapAB } })),
        assignAction: (action, key) => {
          const result = assignPadAction(get().bindings, action, key);
          if (result.ok) set({ bindings: result.bindings });
          return result;
        },
        resetAction: (action) => {
          const result = resetPadAction(get().bindings, action);
          if (result.ok) set({ bindings: result.bindings });
          return result;
        },
        resetAll: () => set({ bindings: resetAllPadBindings() }),
      }),
      {
        name: "thor-pad-bindings",
        storage: createValidatedPersistStorage(storage, PersistedStateSchema),
        partialize: (state) => ({ bindings: state.bindings }),
      },
    ),
  );
}

export const usePadBindingStore = createPadBindingStore(AsyncStorage);

export function usePadBindings(): PadBindings {
  return usePadBindingStore((state) => state.bindings);
}
