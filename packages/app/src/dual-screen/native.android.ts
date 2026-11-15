import { requireNativeModule } from "expo-modules-core";
import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type DisplayInfo,
  type DualSnapshot,
  type GamepadKeyEvent,
  type GamepadStickEvent,
  type SpeechErrorEvent,
  type SpeechHandlers,
  type SpeechLevelEvent,
  type SpeechPartialEvent,
  type SpeechResultEvent,
  type SpeechStartOptions,
} from "./native-contract";

/** Callers import the contract from `./native`, so both platform modules re-export it. */
export * from "./native-contract";

interface PaseoDualDisplayNativeModule {
  enable(): void;
  getDisplays(): DisplayInfo[];
  getState(): DualSnapshot;
  startKeepAlive(): boolean;
  stopKeepAlive(): void;
  /** See `setBottomWindowBackground`; absent on a build that predates it. */
  setBottomWindowBackground?(color: string): void;
  addListener(
    event: "onDisplaysChanged",
    handler: (payload: { displays: DisplayInfo[] }) => void,
  ): { remove(): void };
  addListener(event: "onGamepadKey", handler: (event: GamepadKeyEvent) => void): { remove(): void };
  addListener(
    event: "onGamepadStick",
    handler: (event: GamepadStickEvent) => void,
  ): { remove(): void };
  addListener(event: "onKeepAliveTick", handler: () => void): { remove(): void };
  addListener(
    event: "onDualSnapshot",
    handler: (snapshot: DualSnapshot) => void,
  ): {
    remove(): void;
  };
  /**
   * THOR(speech): Ling speech behind the lower screen's mic. All methods are declared together with
   * the four speech events, so a build that predates them has none of them (see `subscribeSpeech`).
   */
  startSpeech?(options: SpeechStartOptions): Promise<boolean>;
  hasLingKey?(): boolean;
  setLingKey?(value: string): void;
  stopSpeech?(): void;
  cancelSpeech?(): void;
  /** Whether this build can create the Ling recorder; absent on an older build. */
  isLingSpeechAvailable?(): boolean;
  addListener(
    event: "onSpeechLevel",
    handler: (event: SpeechLevelEvent) => void,
  ): { remove(): void };
  addListener(
    event: "onSpeechPartial",
    handler: (event: SpeechPartialEvent) => void,
  ): { remove(): void };
  addListener(
    event: "onSpeechResult",
    handler: (event: SpeechResultEvent) => void,
  ): { remove(): void };
  addListener(
    event: "onSpeechError",
    handler: (event: SpeechErrorEvent) => void,
  ): { remove(): void };
  addListener(event: "onSpeechEnd", handler: () => void): { remove(): void };
}

const module = requireNativeModule<PaseoDualDisplayNativeModule>("PaseoDualDisplay");

export function enableDualDisplay(): void {
  module.enable();
}

export function getDisplays(): DisplayInfo[] {
  return module.getDisplays();
}

/** Snapshot of the current native state; a cold start reads it instead of guessing from zero. */
export function getDualSnapshot(): DualSnapshot {
  const snapshot = module.getState();
  return {
    sequence: snapshot.sequence ?? 0,
    reason: snapshot.reason ?? "snapshot",
    dual: snapshot.dual ?? IDLE_DUAL_STATE,
    metrics: snapshot.metrics ?? null,
    ime: snapshot.ime ?? ZERO_IME_INSET,
  };
}

export function subscribeDisplays(handler: (displays: DisplayInfo[]) => void): () => void {
  const subscription = module.addListener("onDisplaysChanged", (payload) =>
    handler(payload.displays),
  );
  return () => subscription.remove();
}

export function subscribeGamepadKey(handler: (event: GamepadKeyEvent) => void): () => void {
  const subscription = module.addListener("onGamepadKey", handler);
  return () => subscription.remove();
}

/**
 * The right stick, published by native while it is off centre (card P2-14). Events reach JS through
 * the module's event emitter like every other one here, not as a `module.onXxx` method: that form
 * only exists on the bridge proxy, and the module is loaded as a JSI host object (card P2-14c).
 */
export function subscribeGamepadStick(handler: (event: GamepadStickEvent) => void): () => void {
  const subscription = module.addListener("onGamepadStick", handler);
  return () => subscription.remove();
}

/** One complete state per change; the store keeps the highest sequence. */
export function subscribeDualSnapshot(handler: (snapshot: DualSnapshot) => void): () => void {
  const subscription = module.addListener("onDualSnapshot", handler);
  return () => subscription.remove();
}

/**
 * Starts the keep-alive foreground service and reports whether Android accepted the start.
 * `false` is a normal answer (the app may no longer be foreground enough to start a service), and
 * the caller retries on the next departure.
 */
export function startKeepAlive(): boolean {
  return module.startKeepAlive();
}

export function stopKeepAlive(): void {
  module.stopKeepAlive();
}

/**
 * THOR(bottom-theme): the lower window paints its own background with this colour, so a pixel the
 * React tree has not drawn yet does not show the system theme's background (the window's decor
 * colour follows `DayNight`, i.e. the system, not the theme chosen in the app). Absent on a build
 * that predates it.
 */
export function setBottomWindowBackground(color: string): void {
  module.setBottomWindowBackground?.(color);
}

/**
 * Native nudge while the app is backgrounded. JS timers do not fire once the host is paused, so the
 * caller's periodic work has to be driven from here instead.
 */
export function subscribeKeepAliveTick(handler: () => void): () => void {
  const subscription = module.addListener("onKeepAliveTick", handler);
  return () => subscription.remove();
}

/** Whether this build can create the local recorder used by the Ling speech path. */
export function isSpeechSupported(): boolean {
  if (typeof module.startSpeech !== "function") return false;
  const available = module.isLingSpeechAvailable;
  if (typeof available !== "function") return false;
  return available.call(module);
}

/**
 * The four speech callbacks, or an empty subscription on a build that predates them. Registering a
 * listener for an event native does not declare throws, so the probe is the declared method rather
 * than the listener (`subscribeGamepadStick` does the same for the stick).
 */
export function subscribeSpeech(handlers: SpeechHandlers): () => void {
  if (!isSpeechSupported()) return () => {};
  const subscriptions = [
    module.addListener("onSpeechPartial", handlers.onPartial),
    module.addListener("onSpeechResult", handlers.onResult),
    module.addListener("onSpeechError", handlers.onError),
    module.addListener("onSpeechEnd", handlers.onEnd),
  ];
  if (handlers.onLevel) {
    try {
      subscriptions.push(module.addListener("onSpeechLevel", handlers.onLevel));
    } catch {
      // Older native builds predate `onSpeechLevel`; keep listening without live levels.
    }
  }
  return () => {
    subscriptions.forEach((subscription) => subscription.remove());
  };
}

/** Resolves whether a session started; failures arrive as `onSpeechError`, not as a rejection. */
export function startSpeech(options: SpeechStartOptions = {}): Promise<boolean> {
  const start = module.startSpeech;
  if (!start || !isSpeechSupported()) return Promise.resolve(false);
  return start.call(module, options);
}

export function hasLingKey(): boolean {
  return module.hasLingKey?.() ?? false;
}

/** Stores the Ling credential in Android Keystore-backed preferences. */
export function setLingKey(value: string): void {
  if (!module.setLingKey) throw new Error("Ling speech requires a newer Android build.");
  module.setLingKey(value);
}

/** Ends the press but keeps the session: the engine still delivers what it already heard. */
export function stopSpeech(): void {
  module.stopSpeech?.();
}

/** Drops what was said and ends the session now. */
export function cancelSpeech(): void {
  module.cancelSpeech?.();
}
