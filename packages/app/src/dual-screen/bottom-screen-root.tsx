import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native-unistyles";
import { BottomScreenProviders } from "./bottom-screen-providers";
import { BottomComposerScreen } from "./composer/bottom-composer";
import { BottomWindowBackground } from "./window-background";

/**
 * Root component of the bottom-screen surface. It must not use Expo Router, and it must not mount
 * `HostRuntimeBootstrapProvider` a second time: the daemon connection is owned by the top screen.
 */
export function BottomScreenRoot() {
  return (
    <GestureHandlerRootView style={flexStyle}>
      {/* THOR(bottom-theme): the surface colour belongs on a React Native `View`. Unistyles only
          resolves theme styles for the components its Babel plugin remaps, so the background set
          here on `GestureHandlerRootView` never painted: the dock area of the lower window showed
          the window's own background, which follows the system (light) while the app is dark. The
          upper root has always been shaped this way (`src/app/_layout.tsx`). */}
      <View style={styles.root}>
        <BottomWindowBackground />
        <BottomScreenProviders>
          <BottomComposerScreen />
        </BottomScreenProviders>
      </View>
    </GestureHandlerRootView>
  );
}

const flexStyle = { flex: 1 } as const;

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
}));
