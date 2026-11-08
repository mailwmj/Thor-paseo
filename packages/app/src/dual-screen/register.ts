import { AppRegistry } from "react-native";
import { BottomScreenRoot } from "./bottom-screen-root";
import { enableDualDisplay } from "./native";

/**
 * Registers the bottom surface and starts the native side. Only reached from the app entry when the
 * build flag is on, which is why nothing here runs in an ordinary build.
 */
export function registerDualScreen(): void {
  AppRegistry.registerComponent("PaseoBottomScreen", () => BottomScreenRoot);
  enableDualDisplay();
}
