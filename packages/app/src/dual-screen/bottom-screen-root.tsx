import { useCallback, useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native-unistyles";
import { DiffStat } from "@/components/diff-stat";

/**
 * Root component of the bottom-screen surface. It must not use Expo Router, and it must not mount
 * `HostRuntimeBootstrapProvider` a second time: the daemon connection is owned by the top screen.
 */
export interface BottomScreenProps {
  displayId?: number;
  widthPx?: number;
  heightPx?: number;
  densityDpi?: number;
}

export function BottomScreenRoot({ displayId, widthPx, heightPx, densityDpi }: BottomScreenProps) {
  const [layout, setLayout] = useState<{ width: number; height: number } | null>(null);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLayout({ width: Math.round(width), height: Math.round(height) });
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <View style={styles.card} onLayout={onLayout}>
        <Text style={styles.title}>PaseoBottomScreen</Text>
        <Text style={styles.line}>displayId {displayId ?? "unknown"}</Text>
        <Text style={styles.line}>
          {widthPx ?? "?"}x{heightPx ?? "?"}px @ {densityDpi ?? "?"}dpi
        </Text>
        <Text style={styles.line}>
          onLayout {layout ? `${layout.width}x${layout.height}dp` : "pending"}
        </Text>
        {/* Existing Unistyles-themed component: proves the theme runtime works in this surface. */}
        <DiffStat additions={12} deletions={3} />
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create((theme) => ({
  root: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  card: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing[2],
  },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.lg,
    fontWeight: theme.fontWeight.semibold,
  },
  line: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
  },
}));
