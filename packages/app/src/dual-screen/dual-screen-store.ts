import { create } from "zustand";
import {
  IDLE_DUAL_STATE,
  type BottomImeInset,
  type BottomSurfaceMetrics,
  type DualSnapshot,
  type DualState,
} from "./native";

/**
 * The one place that decides whether dual-screen mode is on: the bottom window is visible, its
 * display is on, and the app is in the foreground. Every one of the three is a fact reported by
 * native, so nothing here is inferred from layout, `Dimensions` or timers.
 *
 * `surfaceVisible`, not `surfaceMounted`, is the first fact: a suspended window keeps its surface
 * but is hidden, and that is exactly the state a pending density check leaves it in.
 */
export function computeDualActive(state: DualState): boolean {
  return state.surfaceVisible && state.displayOn && state.foreground;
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
   * Sequence of the newest snapshot applied. Native publishes one complete state per change under a
   * single monotonic counter, so "newer" is a comparison and partial payloads never have to be
   * merged field by field.
   */
  sequence: number;
  applySnapshot: (snapshot: DualSnapshot) => void;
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

  /**
   * Applies a whole state or nothing. A snapshot that is not newer is dropped: it either describes
   * the same moment or one that events have already moved past.
   */
  applySnapshot: (snapshot) =>
    set((state) => {
      if (snapshot.sequence <= state.sequence) return state;
      return {
        dual: snapshot.dual,
        surface: snapshot.metrics ? surfaceFrom(snapshot.metrics) : null,
        ime: imeFrom(snapshot.ime),
        sequence: snapshot.sequence,
      };
    }),

  reset: () => set({ dual: IDLE_DUAL_STATE, surface: null, ime: IDLE_IME, sequence: 0 }),
}));

/** True only in dual-screen mode. Read this instead of assembling a condition. */
export function useDualActive(): boolean {
  return useDualScreenStore((state) => computeDualActive(state.dual));
}

/**
 * Whether the bottom tree should stay mounted: true while the surface exists, not only while the
 * window is visible. Suspending (app in the background, Thor panel closed) hides the window and
 * keeps the surface, so the open console page and the composer's editing session survive it. Only a
 * surface that is really gone takes the tree with it.
 */
export function useDualSurfaceMounted(): boolean {
  return useDualScreenStore((state) => state.dual.surfaceMounted);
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

/**
 * Epoch of the lower surface, bumped by native every time that window is rebuilt. Anything measured
 * against the previous surface has to be re-read when this changes (UX-v2 card R2-01).
 */
export function useBottomSurfaceGeneration(): number {
  return useDualScreenStore((state) => state.surface?.generation ?? 0);
}
