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
 * Everything about the bottom screen at one moment, as native published it.
 *
 * Native sends one of these per change instead of per-field events: a partial payload would have to
 * be merged against a snapshot by sequence, and a newer payload carrying only one field would make
 * the snapshot's other fields look old (P2-02 review, blocker). JS keeps the highest `sequence`.
 */
export interface DualSnapshot {
  sequence: number;
  reason: string;
  dual: DualState;
  metrics: BottomSurfaceMetrics | null;
  ime: BottomImeInset;
}

/**
 * The three facts that decide dual-screen mode, all reported by native.
 *
 * `surfaceVisible` — not `surfaceMounted` — is what counts: a suspended window keeps its surface but
 * is hidden, and hiding happens while a density check is pending (P2-02 review, important 4).
 */
export interface DualState {
  surfaceMounted: boolean;
  surfaceVisible: boolean;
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
export interface BottomSurfaceMetrics {
  generation: number;
  widthPx: number;
  heightPx: number;
  densityDpi: number;
}

/** Height of the visible IME in the bottom window's own pixel space. Zero when it is closed. */
export interface BottomImeInset {
  generation: number;
  bottomPx: number;
  densityDpi: number;
}

/** Shape of the event payload as well as of `getState()`. */
export type DualSnapshotPayload = DualSnapshot;

export const IDLE_DUAL_STATE: DualState = {
  surfaceMounted: false,
  surfaceVisible: false,
  displayOn: false,
  foreground: false,
  displayId: null,
  generation: 0,
  reason: "init",
};

export const ZERO_IME_INSET: BottomImeInset = { generation: 0, bottomPx: 0, densityDpi: 0 };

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
