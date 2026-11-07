import { create } from "zustand";
import type { DisplayInfo, GamepadKeyEvent } from "./native";

const KEY_LOG_LIMIT = 30;

/**
 * Diagnostic state shared by both screens. Both RN surfaces run in the same JS runtime, so this
 * single module-level store is the proof that the two surfaces share state (PoC question Q2).
 */
interface ThorPocState {
  counter: number;
  keyLog: GamepadKeyEvent[];
  displays: DisplayInfo[];
  lastSent: string | null;
  increment: () => void;
  addKey: (event: GamepadKeyEvent) => void;
  setDisplays: (displays: DisplayInfo[]) => void;
  setLastSent: (value: string) => void;
}

export const useThorPocStore = create<ThorPocState>((set) => ({
  counter: 0,
  keyLog: [],
  displays: [],
  lastSent: null,
  increment: () => set((state) => ({ counter: state.counter + 1 })),
  addKey: (event) => set((state) => ({ keyLog: [event, ...state.keyLog].slice(0, KEY_LOG_LIMIT) })),
  setDisplays: (displays) => set({ displays }),
  setLastSent: (lastSent) => set({ lastSent }),
}));
