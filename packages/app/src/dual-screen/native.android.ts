import { requireNativeModule } from "expo-modules-core";
import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type BottomImeInset,
  type BottomSurfaceMetrics,
  type DisplayInfo,
  type DualSnapshot,
  type DualState,
  type GamepadKeyEvent,
} from "./native";

interface PaseoDualDisplayNativeModule {
  enable(): void;
  getDisplays(): DisplayInfo[];
  getState(): DualSnapshot;
  addListener(
    event: "onDisplaysChanged",
    handler: (payload: { displays: DisplayInfo[] }) => void,
  ): { remove(): void };
  addListener(event: "onGamepadKey", handler: (event: GamepadKeyEvent) => void): { remove(): void };
  addListener(event: "onDualState", handler: (state: DualState) => void): { remove(): void };
  addListener(
    event: "onBottomSurfaceMetrics",
    handler: (metrics: BottomSurfaceMetrics) => void,
  ): { remove(): void };
  addListener(
    event: "onBottomImeInset",
    handler: (inset: BottomImeInset) => void,
  ): { remove(): void };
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

export function subscribeDualState(handler: (state: DualState) => void): () => void {
  const subscription = module.addListener("onDualState", handler);
  return () => subscription.remove();
}

export function subscribeBottomSurfaceMetrics(
  handler: (metrics: BottomSurfaceMetrics) => void,
): () => void {
  const subscription = module.addListener("onBottomSurfaceMetrics", handler);
  return () => subscription.remove();
}

export function subscribeBottomImeInset(handler: (inset: BottomImeInset) => void): () => void {
  const subscription = module.addListener("onBottomImeInset", handler);
  return () => subscription.remove();
}
