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
  type GamepadStickEvent,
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

/** No stick outside Android: nothing publishes an axis here, so the upper screen never scrolls. */
export function subscribeGamepadStick(_handler: (event: GamepadStickEvent) => void): () => void {
  return () => {};
}

export function subscribeDualSnapshot(_handler: (snapshot: DualSnapshot) => void): () => void {
  return () => {};
}

/** No foreground service outside Android: nothing to keep alive and no notification to show. */
export function startKeepAlive(): boolean {
  return false;
}

export function stopKeepAlive(): void {}

/**
 * The background nudge. Only Android has one: elsewhere the caller's own timers keep running, so
 * there is nothing to deliver.
 */
export function subscribeKeepAliveTick(_handler: () => void): () => void {
  return () => {};
}
