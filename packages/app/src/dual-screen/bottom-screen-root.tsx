import { useEffect, useState } from "react";
import { Modal, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { EditingTextInput } from "@/components/ui/text-input";
import { BottomScreenProviders } from "./bottom-screen-providers";
import { dualLog } from "./dual-screen-connection";
import { useBottomImeInset, useBottomSurfaceMetrics } from "./dual-screen-store";

/**
 * Root component of the bottom-screen surface. It must not use Expo Router, and it must not mount
 * `HostRuntimeBootstrapProvider` a second time: the daemon connection is owned by the top screen.
 */
export function BottomScreenRoot() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <BottomScreenProviders>
        <ConsoleShell />
      </BottomScreenProviders>
    </GestureHandlerRootView>
  );
}

/**
 * The console shell is empty on purpose: background and safe area, no copy, no diagnostics on
 * screen. P2-05 and later cards fill it.
 *
 * It reads the two native facts this card is about because it is the only bottom-subtree consumer
 * until then. `Dimensions` and `useWindowDimensions` report the *top* screen inside this subtree, so
 * these hooks are the only correct source; the log lines are how V7 is checked.
 */
function ConsoleShell() {
  const surface = useBottomSurfaceMetrics();
  // THOR(L7-diagnosis): temporary trigger for V6. An RN Modal opened from this screen lives in an
  // activity dialog window; the crash happens when the bottom screen is tapped while it is open.
  const [debugModalOpen, setDebugModalOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDebugModalOpen(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  const imeDp = useBottomImeInset();
  // THOR(L7-diagnosis): temporary field for V7. The empty shell has nothing to type into, so the
  // bottom window's IME cannot be raised without one.
  const [debugText, setDebugText] = useState("");

  useEffect(() => {
    if (!surface) return;
    dualLog(
      `bottom metrics hook epoch=${surface.generation} ` +
        `${surface.widthDp.toFixed(1)}x${surface.heightDp.toFixed(1)}dp @${surface.densityDpi}dpi`,
    );
  }, [surface]);

  useEffect(() => {
    dualLog(`bottom ime hook ${imeDp.toFixed(1)}dp`);
  }, [imeDp]);

  return (
    <SafeAreaView style={styles.shell} edges={["top", "bottom", "left", "right"]}>
      <View style={styles.content}>
        <EditingTextInput
          initialValue={debugText}
          onChangeText={setDebugText}
          placeholder="V7"
          style={styles.debugInput}
        />
      </View>
      <Modal visible={debugModalOpen} transparent animationType="none">
        <View style={styles.content} />
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  shell: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  content: {
    flex: 1,
  },
  debugInput: {
    margin: 24,
    height: 48,
    backgroundColor: theme.colors.surface2,
  },
}));
