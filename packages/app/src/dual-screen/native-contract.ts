/**
 * Platform-agnostic contract for the Thor dual-display native module.
 *
 * This file deliberately carries no platform suffix and is not named `native`: Metro resolves
 * `"./native"` inside `native.android.ts` to that same file, so a shared contract placed there
 * would have no definition at all on Android (the store would start with `dual: undefined`).
 * Both `native.ts` (no-op) and `native.android.ts` import from here instead.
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
 * One reading of a stick, as native published it (P2-UX §4, card P2-14; two sticks from P2-33).
 *
 * A stick is not a key: it has a value, it is held, and it says nothing at all while it is at rest.
 * Native therefore repeats the current value while the stick is off centre and publishes a centred
 * reading when it is let go, so JS can tell "held still" from "released" (`keys/upper-scroll.ts`
 * stops on silence).
 */
export interface GamepadStickEvent {
  /**
   * Which stick this reading is for. Absent means the right one: a build that predates the split
   * published one combined reading, and the right stick is what it meant.
   */
  stick?: "left" | "right";
  /**
   * Horizontal axis in `[-1, 1]`: **+1 is the stick pushed right**. Absent on a build that predates
   * the split, which reported the vertical axis alone; a reader treats it as 0.
   */
  axisX?: number;
  /**
   * Vertical axis in `[-1, 1]`: **+1 is the stick pushed down, towards the user**, −1 is pushed up,
   * 0 is centred. A vendor whose axis runs the other way is negated native-side, so this sign is
   * the one the scroll follows.
   */
  axisY: number;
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

/**
 * Why Ling speech could not deliver words.
 *
 * One code per message the lower screen shows, so JS does not need to interpret native error
 * numbers to choose a message.
 */
export type SpeechErrorCode =
  /** Ling has not been configured on this device. */
  | "missing-key"
  /** Kept for compatibility with older native builds. */
  | "no-service"
  /** `RECORD_AUDIO` was refused. */
  | "permission-denied"
  /** The engine heard nothing. */
  | "no-speech"
  /** The engine could not reach its online service. */
  | "network"
  /** The recording itself failed. */
  | "audio"
  /** A session was already listening. */
  | "busy"
  /**
   * The session was cut short from outside — the app left the foreground, another app took the
   * microphone, the engine was cancelled. The session just ends; the user reads nothing.
   */
  | "interrupted"
  /** Anything with no message of its own; `detail` keeps Android's word for it. */
  | "unknown";

/** Options of one press: no language means the system's own, which is what a Chinese UI expects. */
export interface SpeechStartOptions {
  locale?: string;
  /** Identifies the push-to-talk surface for native lifecycle diagnostics. */
  scope?: "bottom" | "composer";
  /** Trigger input source so native aligns timing metrics to press-down when triggered by Y. */
  source?: "y" | "mic";
}

/** What the engine has heard so far. It replaces the previous partial, it does not extend it. */
export interface SpeechPartialEvent {
  text: string;
}

/** Normalized live microphone loudness in `[0, 1]`, emitted only while recording. */
export interface SpeechLevelEvent {
  level: number;
  /** Unclipped frame loudness in dBFS (`[-96, 0]`), when supplied by native. */
  db?: number;
}

/** The session's final words. They replace the partial results of the same session. */
export interface SpeechResultEvent {
  text: string;
}

/** One failed session. Every failure is delivered here, including the ones decided before a start. */
export interface SpeechErrorEvent {
  code: SpeechErrorCode;
  detail?: string;
}

/** The events a speech session reports; `onLevel` is optional for older JS/native builds. */
export interface SpeechHandlers {
  onLevel?(event: SpeechLevelEvent): void;
  onPartial(event: SpeechPartialEvent): void;
  onResult(event: SpeechResultEvent): void;
  onError(event: SpeechErrorEvent): void;
  /** Always last: the session is over, whether it produced words or an error. */
  onEnd(): void;
}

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
