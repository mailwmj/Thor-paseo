/**
 * Contract for the Thor dual-screen PoC native module. The Android implementation lives in
 * `native.android.ts`; every other platform gets the no-op version below.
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
}

export interface BottomSurfaceState {
  state: "mounted" | "unmounted";
  reason: string;
  displayId: number | null;
}

export interface FocusState {
  topFocusedDisplayId: number | null;
  bottomFocusable: boolean;
}

export function enableDualDisplay(): void {}

export function getDisplays(): DisplayInfo[] {
  return [];
}

export function setBottomFocusable(_focusable: boolean): void {}

export function subscribeDisplays(_handler: (displays: DisplayInfo[]) => void): () => void {
  return () => {};
}

export function subscribeGamepadKey(_handler: (event: GamepadKeyEvent) => void): () => void {
  return () => {};
}

export function subscribeBottomSurfaceState(
  _handler: (state: BottomSurfaceState) => void,
): () => void {
  return () => {};
}

export function subscribeFocus(_handler: (state: FocusState) => void): () => void {
  return () => {};
}
