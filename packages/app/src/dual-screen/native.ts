/**
 * Contract for the Thor dual-display native module. The Android implementation lives in
 * `native.android.ts`; every other platform gets the no-op version below.
 *
 * Types and idle constants live in `native-contract.ts`; this file re-exports them so callers can
 * keep importing from `./native`.
 */

import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type DisplayInfo,
  type DualSnapshot,
  type GamepadKeyEvent,
} from "./native-contract";

export * from "./native-contract";

export function enableDualDisplay(): void {}

export function getDisplays(): DisplayInfo[] {
  return [];
}

export function getDualSnapshot(): DualSnapshot {
  return {
    sequence: 0,
    reason: "init",
    dual: IDLE_DUAL_STATE,
    metrics: null,
    ime: ZERO_IME_INSET,
  };
}

export function subscribeDisplays(_handler: (displays: DisplayInfo[]) => void): () => void {
  return () => {};
}

export function subscribeGamepadKey(_handler: (event: GamepadKeyEvent) => void): () => void {
  return () => {};
}

export function subscribeDualSnapshot(_handler: (snapshot: DualSnapshot) => void): () => void {
  return () => {};
}
