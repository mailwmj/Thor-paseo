/**
 * Contract for the Thor dual-display native module. The Android implementation lives in
 * `native.android.ts`; every other platform gets the no-op version below.
 *
 * The JS state layer consumes only these values: the module reports facts (a surface is mounted, the
 * bottom display is on, the activity is in the foreground) and JS never infers them from layout or
 * from `Dimensions`.
 */

export type DisplayRole = "top" | "bottom" | "other";

export interface DisplayInfo {
  displayId: number;
  name: string;
  state: "on" | "off" | "unknown";
  widthPx: number;
  heightPx: number;
  densityDpi: number;
  role: DisplayRole;
}

export interface GamepadKeyEvent {
  keyCode: number;
  keyName: string;
  action: "down" | "up";
  repeatCount: number;
  window: "top" | "bottom";
  deviceName: string;
  synthetic: boolean;
}

/**
 * Ordering key shared by events and the snapshot: every payload native publishes gets the next value
 * of one monotonic counter, and JS applies a payload only when its sequence is newer than the last
 * one applied. Without it a snapshot taken across the subscription gap could overwrite an event.
 */
export interface Sequenced {
  sequence: number;
}

/**
 * Everything that decides whether dual-screen mode is on, as reported by native.
 *
 * `generation` is the surface epoch: it increases whenever the bottom surface is mounted, remounted
 * or unmounted, so payloads that were produced by a window that no longer exists can be told apart
 * from the current one.
 */
export interface DualState extends Sequenced {
  surfaceMounted: boolean;
  /**
   * The bottom screen is really visible: its display reports on *and* the vendor panel switch is not
   * off. Keeping `Display.State` ON while the panel is dark is a Thor quirk, so native folds the
   * panel setting in here instead of exposing two facts that can disagree
   * (`thor-results/P2-02/final/v2-signal-settings-diff.txt`).
   */
  displayOn: boolean;
  foreground: boolean;
  displayId: number | null;
  generation: number;
  reason: string;
}

/** Size of the bottom surface, measured native-side at mount and at every remount. */
export interface BottomSurfaceMetrics extends Sequenced {
  generation: number;
  widthPx: number;
  heightPx: number;
  densityDpi: number;
}

/** Height of the visible IME in the bottom window's own pixel space. Zero when it is closed. */
export interface BottomImeInset extends Sequenced {
  generation: number;
  bottomPx: number;
  densityDpi: number;
}

/** Cold-start and reconnect snapshot: what JS needs to start from the real state, not from zero. */
export interface DualSnapshot extends Sequenced {
  dual: DualState;
  metrics: BottomSurfaceMetrics | null;
  ime: BottomImeInset;
}

export const IDLE_DUAL_STATE: DualState = {
  sequence: 0,
  surfaceMounted: false,
  displayOn: false,
  foreground: false,
  displayId: null,
  generation: 0,
  reason: "init",
};

export const ZERO_IME_INSET: BottomImeInset = {
  sequence: 0,
  generation: 0,
  bottomPx: 0,
  densityDpi: 0,
};

export function enableDualDisplay(): void {}

export function getDisplays(): DisplayInfo[] {
  return [];
}

export function getDualSnapshot(): DualSnapshot {
  return { sequence: 0, dual: IDLE_DUAL_STATE, metrics: null, ime: ZERO_IME_INSET };
}

export function subscribeDisplays(_handler: (displays: DisplayInfo[]) => void): () => void {
  return () => {};
}

export function subscribeGamepadKey(_handler: (event: GamepadKeyEvent) => void): () => void {
  return () => {};
}

export function subscribeDualState(_handler: (state: DualState) => void): () => void {
  return () => {};
}

export function subscribeBottomSurfaceMetrics(
  _handler: (metrics: BottomSurfaceMetrics) => void,
): () => void {
  return () => {};
}

export function subscribeBottomImeInset(_handler: (inset: BottomImeInset) => void): () => void {
  return () => {};
}
