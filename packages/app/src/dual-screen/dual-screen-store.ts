import { create } from "zustand";
import {
  IDLE_DUAL_STATE,
  type BottomImeInset,
  type BottomSurfaceMetrics,
  type DualSnapshot,
  type DualState,
} from "./native";

/**
 * The one place that decides whether dual-screen mode is on: a mounted bottom surface, a bottom
 * display that is on, and an app in the foreground. Every one of the three is a fact reported by
 * native, so nothing here is inferred from layout, `Dimensions` or timers.
 *
 * Anything that needs to know "are we in dual-screen mode" reads this function's result through
 * `useDualActive()`; no caller assembles its own condition.
 */
export function computeDualActive(state: DualState): boolean {
  return state.surfaceMounted && state.displayOn && state.foreground;
}

/**
 * Pixels to dp without rounding: the bottom screen's density is not an integer multiple of 160
 * (1240px at 369dpi is 537.7dp), and rounding here would leak into every consumer.
 */
export function toDp(px: number, densityDpi: number): number {
  return densityDpi > 0 ? px / (densityDpi / 160) : 0;
}

/** Bottom surface size in dp. Kept in dp so the consumer never has to divide by density again. */
export interface BottomSurface {
  generation: number;
  widthDp: number;
  heightDp: number;
  densityDpi: number;
}

/** Bottom window's own IME height. Zero means closed. */
export interface BottomIme {
  generation: number;
  bottomPx: number;
  bottomDp: number;
  densityDpi: number;
}

const IDLE_IME: BottomIme = { generation: 0, bottomPx: 0, bottomDp: 0, densityDpi: 0 };

interface DualScreenState {
  dual: DualState;
  surface: BottomSurface | null;
  ime: BottomIme;
  /**
   * Highest payload sequence already applied. Native numbers every event and the snapshot from one
   * counter, so "newer" is a comparison rather than an assumption about delivery order.
   */
  sequence: number;
  /**
   * Highest surface epoch already applied. Native bumps it whenever the bottom surface is mounted,
   * remounted or unmounted, so a payload that carries an older epoch came from a window that no
   * longer exists and must be dropped instead of resurrecting a dead value.
   */
  epoch: number;
  applySnapshot: (snapshot: DualSnapshot) => void;
  applyDualState: (state: DualState) => void;
  applySurfaceMetrics: (metrics: BottomSurfaceMetrics) => void;
  applyImeInset: (inset: BottomImeInset) => void;
  reset: () => void;
}

function surfaceFrom(metrics: BottomSurfaceMetrics): BottomSurface {
  return {
    generation: metrics.generation,
    widthDp: toDp(metrics.widthPx, metrics.densityDpi),
    heightDp: toDp(metrics.heightPx, metrics.densityDpi),
    densityDpi: metrics.densityDpi,
  };
}

function imeFrom(inset: BottomImeInset): BottomIme {
  return {
    generation: inset.generation,
    bottomPx: inset.bottomPx,
    bottomDp: toDp(inset.bottomPx, inset.densityDpi),
    densityDpi: inset.densityDpi,
  };
}

export const useDualScreenStore = create<DualScreenState>((set) => ({
  dual: IDLE_DUAL_STATE,
  surface: null,
  ime: IDLE_IME,
  sequence: 0,
  epoch: 0,

  /**
   * Seeds the store from the native snapshot. It is read after the subscriptions are installed, so
   * an event may already have been applied: the snapshot only wins when its sequence is newer.
   */
  applySnapshot: (snapshot) =>
    set((state) => {
      if (snapshot.sequence <= state.sequence) return state;
      return {
        dual: snapshot.dual,
        surface: snapshot.metrics ? surfaceFrom(snapshot.metrics) : null,
        ime: imeFrom(snapshot.ime),
        sequence: snapshot.sequence,
        epoch: Math.max(
          state.epoch,
          snapshot.dual.generation,
          snapshot.metrics?.generation ?? 0,
          snapshot.ime.generation,
        ),
      };
    }),

  applyDualState: (dual) =>
    set((state) => {
      if (dual.sequence <= state.sequence) return state;
      if (dual.generation < state.epoch) return state;
      return {
        sequence: dual.sequence,
        dual,
        epoch: dual.generation,
        // An unmounted surface owns no window, so its IME and size describe nothing. The matching
        // zeroed payloads come from native; dropping them here as well keeps a stale order from
        // leaving values behind.
        surface: dual.surfaceMounted ? state.surface : null,
        ime: dual.surfaceMounted ? state.ime : IDLE_IME,
      };
    }),

  applySurfaceMetrics: (metrics) =>
    set((state) => {
      if (metrics.sequence <= state.sequence) return state;
      if (metrics.generation < state.epoch) return state;
      return {
        surface: surfaceFrom(metrics),
        sequence: metrics.sequence,
        epoch: metrics.generation,
      };
    }),

  applyImeInset: (inset) =>
    set((state) => {
      if (inset.sequence <= state.sequence) return state;
      if (inset.generation < state.epoch) return state;
      return { ime: imeFrom(inset), sequence: inset.sequence, epoch: inset.generation };
    }),

  reset: () => set({ dual: IDLE_DUAL_STATE, surface: null, ime: IDLE_IME, sequence: 0, epoch: 0 }),
}));

/** True only in dual-screen mode. Read this instead of assembling a condition. */
export function useDualActive(): boolean {
  return useDualScreenStore((state) => computeDualActive(state.dual));
}

/**
 * Size of this surface, in dp. Only meaningful inside the bottom-screen subtree: the top screen has
 * its own window and gets its size from `useWindowDimensions`.
 */
export function useBottomSurfaceMetrics(): BottomSurface | null {
  return useDualScreenStore((state) => state.surface);
}

/**
 * Height of the keyboard in the bottom window, in dp, measured from that window's own insets.
 * `react-native-keyboard-controller` measures the activity window, so its value is 0 here.
 */
export function useBottomImeInset(): number {
  return useDualScreenStore((state) => state.ime.bottomDp);
}
