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
import { startThorPoc, THOR_POC_ENABLED } from "./src/dual-screen/poc";

startWatchdog();
if (THOR_POC_ENABLED) {
  // The surface is registered only for the PoC so ordinary bundles stay identical to upstream.
  // oxlint-disable-next-line import/no-commonjs -- Registration must not pull the tree into other builds.
  const { BottomScreenRoot } = require("./src/dual-screen/bottom-screen-root") as {
    BottomScreenRoot: React.ComponentType<Record<string, unknown>>;
  };
  AppRegistry.registerComponent("PaseoBottomScreen", () => BottomScreenRoot);
}
renderRootComponent(RootApp);
startThorPoc();
