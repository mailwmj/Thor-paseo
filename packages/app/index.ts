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
import { startWatchdog } from "./src/watchdog";
import { RootApp } from "./src/root-app";
import { THOR_DUAL_ENABLED } from "./src/dual-build-flag";

startWatchdog();
// THOR(dual-mount M2): the second surface registers here, behind the build flag.
if (THOR_DUAL_ENABLED) {
  // Registration and the native enable call are behind the build flag so an ordinary bundle never
  // evaluates anything under `src/dual-screen/`.
  // oxlint-disable-next-line import/no-commonjs -- Registration must not pull the tree into other builds.
  const { registerDualScreen } =
    require("./src/dual-screen/register") as typeof import("./src/dual-screen/register");
  registerDualScreen();
}
renderRootComponent(RootApp);
