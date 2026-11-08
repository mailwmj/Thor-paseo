import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native-unistyles";
import { OverlayLab } from "./overlay-lab";

/**
 * Root component of the bottom-screen surface. It must not use Expo Router, and it must not mount
 * `HostRuntimeBootstrapProvider` a second time: the daemon connection is owned by the top screen.
 *
 * P2-01 puts the temporary overlay experiment page here; P2-02 replaces it with the real console.
 */
export interface BottomScreenProps {
  displayId?: number;
  widthPx?: number;
  heightPx?: number;
  densityDpi?: number;
}

export function BottomScreenRoot({ displayId, widthPx, heightPx, densityDpi }: BottomScreenProps) {
  return (
    <GestureHandlerRootView style={styles.root}>
      <OverlayLab
        displayId={displayId}
        widthPx={widthPx}
        heightPx={heightPx}
        densityDpi={densityDpi}
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
}));
