import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native-unistyles";
import { BottomScreenProviders } from "./bottom-screen-providers";
import { BottomComposerScreen } from "./composer/bottom-composer";

/**
 * Root component of the bottom-screen surface. It must not use Expo Router, and it must not mount
 * `HostRuntimeBootstrapProvider` a second time: the daemon connection is owned by the top screen.
 */
export function BottomScreenRoot() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <BottomScreenProviders>
        <BottomComposerScreen />
      </BottomScreenProviders>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
}));
