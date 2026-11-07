import { create } from "zustand";
import type { DisplayInfo, GamepadKeyEvent } from "./native";

const KEY_LOG_LIMIT = 30;

/** A key event plus a monotonic id, so list rendering has a stable key. */
export type LoggedKeyEvent = GamepadKeyEvent & { id: number };

/**
 * Diagnostic state shared by both screens. Both RN surfaces run in the same JS runtime, so this
 * single module-level store is the proof that the two surfaces share state (PoC question Q2).
 */
interface ThorPocState {
  counter: number;
  keyLog: LoggedKeyEvent[];
  keySequence: number;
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
  keySequence: 0,
  displays: [],
  lastSent: null,
  increment: () => set((state) => ({ counter: state.counter + 1 })),
  addKey: (event) =>
    set((state) => ({
      keyLog: [{ ...event, id: state.keySequence }, ...state.keyLog].slice(0, KEY_LOG_LIMIT),
      keySequence: state.keySequence + 1,
    })),
  setDisplays: (displays) => set({ displays }),
  setLastSent: (lastSent) => set({ lastSent }),
}));
