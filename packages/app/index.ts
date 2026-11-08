// Install runtime polyfills before any other module evaluates. Keep this the first import.
// oxlint-disable-next-line import/no-unassigned-import -- Polyfills install on import.
import "./src/polyfills/install-early";

// Configure Unistyles before Expo Router pulls in any components using StyleSheet.
import "./src/styles/unistyles";
// oxlint-disable-next-line import/no-unassigned-import -- Preserve Expo's entry side effects.
import "@expo/metro-runtime";
// oxlint-disable-next-line import/no-unassigned-import -- Preserve Expo's entry side effects.
import "expo-router/build/fast-refresh";
import { renderRootComponent } from "expo-router/build/renderRootComponent";
import type React from "react";
import { AppRegistry } from "react-native";
import { startWatchdog } from "./src/watchdog";
import { RootApp } from "./src/root-app";

startWatchdog();
// THOR(cross-root-shared): Do not evaluate any Thor module in ordinary builds, including the old PoC entry.
if (process.env.EXPO_PUBLIC_THOR_DUAL === "1") {
  // oxlint-disable-next-line import/no-commonjs -- Registration must not pull the tree into other builds.
  const { BottomScreenRoot } = require("./src/dual-screen/bottom-screen-root") as {
    BottomScreenRoot: React.ComponentType<Record<string, unknown>>;
  };
  AppRegistry.registerComponent("PaseoBottomScreen", () => BottomScreenRoot);
}
renderRootComponent(RootApp);
// THOR(cross-root-shared): P2-02 will replace this guarded PoC startup with its formal host.
if (process.env.EXPO_PUBLIC_THOR_DUAL === "1") {
  // oxlint-disable-next-line import/no-commonjs -- The disabled build must not load the native bridge.
  const { startThorPoc } =
    require("./src/dual-screen/poc") as typeof import("./src/dual-screen/poc");
  startThorPoc();
}
