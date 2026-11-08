import { requireNativeModule } from "expo-modules-core";
import type { BottomImeInset, BottomSurfaceState, DisplayInfo, GamepadKeyEvent } from "./native";

interface PaseoDualDisplayNativeModule {
  enable(): void;
  getDisplays(): DisplayInfo[];
  addListener(
    event: "onDisplaysChanged",
    handler: (payload: { displays: DisplayInfo[] }) => void,
  ): { remove(): void };
  addListener(event: "onGamepadKey", handler: (event: GamepadKeyEvent) => void): { remove(): void };
  addListener(
    event: "onBottomSurfaceState",
    handler: (state: BottomSurfaceState) => void,
  ): { remove(): void };
  addListener(
    event: "onBottomImeInset",
    handler: (inset: BottomImeInset) => void,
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

export function subscribeBottomSurfaceState(
  handler: (state: BottomSurfaceState) => void,
): () => void {
  const subscription = module.addListener("onBottomSurfaceState", handler);
  return () => subscription.remove();
}

export function subscribeBottomImeInset(handler: (inset: BottomImeInset) => void): () => void {
  const subscription = module.addListener("onBottomImeInset", handler);
  return () => subscription.remove();
}
