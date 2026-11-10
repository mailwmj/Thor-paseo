import { requireNativeModule } from "expo-modules-core";
import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type DisplayInfo,
  type DualSnapshot,
  type GamepadKeyEvent,
  type GamepadStickEvent,
} from "./native-contract";

/** Callers import the contract from `./native`, so both platform modules re-export it. */
export * from "./native-contract";

interface PaseoDualDisplayNativeModule {
  enable(): void;
  getDisplays(): DisplayInfo[];
  getState(): DualSnapshot;
  startKeepAlive(): boolean;
  stopKeepAlive(): void;
  addListener(
    event: "onDisplaysChanged",
    handler: (payload: { displays: DisplayInfo[] }) => void,
  ): { remove(): void };
  addListener(event: "onGamepadKey", handler: (event: GamepadKeyEvent) => void): { remove(): void };
  /**
   * Declared by native together with the key event. Absent on a build that predates the stick
   * (see `subscribeGamepadStick`), so it is optional here.
   */
  onGamepadStick?(handler: (event: GamepadStickEvent) => void): { remove(): void };
  addListener(event: "onKeepAliveTick", handler: () => void): { remove(): void };
  addListener(
    event: "onDualSnapshot",
    handler: (snapshot: DualSnapshot) => void,
  ): {
    remove(): void;
  };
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
 * The right stick. Registering a listener for an event native does not declare throws, so a build
 * whose native module predates the stick answers "no stick" instead of crashing at startup.
 */
export function subscribeGamepadStick(handler: (event: GamepadStickEvent) => void): () => void {
  const subscribe = module.onGamepadStick;
  if (!subscribe) return () => {};
  const subscription = subscribe.call(module, handler);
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
 * Native nudge while the app is backgrounded. JS timers do not fire once the host is paused, so the
 * caller's periodic work has to be driven from here instead.
 */
export function subscribeKeepAliveTick(handler: () => void): () => void {
  const subscription = module.addListener("onKeepAliveTick", handler);
  return () => subscription.remove();
}
