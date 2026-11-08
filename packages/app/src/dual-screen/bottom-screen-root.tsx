import { useCallback, useRef, useState } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StyleSheet } from "react-native-unistyles";
import { DiffStat } from "@/components/diff-stat";
import { Button } from "@/components/ui/button";
import { EditingTextInput, type EditingTextInputHandle } from "@/components/ui/text-input";
import { useThorPocStore } from "./poc-store";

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
  const counter = useThorPocStore((state) => state.counter);
  const increment = useThorPocStore((state) => state.increment);
  const displays = useThorPocStore((state) => state.displays);
  const keyLog = useThorPocStore((state) => state.keyLog);
  const setLastSent = useThorPocStore((state) => state.setLastSent);
  const inputRef = useRef<EditingTextInputHandle>(null);
  const send = useCallback(() => {
    const value = inputRef.current?.getText().trim() ?? "";
    if (value.length > 0) setLastSent(value);
    // Clear the draft before reset() rebuilds the native field. reset() remounts the input with
    // autoFocus when it is focused, and that focus change made the host restart the input connection
    // during the send transition, which is what dropped the next key's DOWN
    // (thor-results/P1.5-verify/A5-r1-logcat.txt). Blurring first leaves nothing to re-focus.
    inputRef.current?.blur();
    inputRef.current?.reset();
  }, [setLastSent]);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLayout({ width: Math.round(width), height: Math.round(height) });
  }, []);
  const onIncrement = useCallback(() => increment(), [increment]);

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
        <Text style={styles.line}>displays {displays.length}</Text>
        <DiffStat additions={12} deletions={3} />
        <View style={styles.keyLog}>
          {keyLog.slice(0, 10).map((entry) => (
            <Text key={entry.id} style={styles.line}>
              {entry.keyName} {entry.action} {entry.window}
              {entry.synthetic ? " synthetic" : ""}
            </Text>
          ))}
        </View>
      </View>
      <View style={styles.composer}>
        <EditingTextInput
          ref={inputRef}
          style={styles.input}
          onSubmitEditing={send}
          disableFullscreenUI
          placeholder="底部输入"
          testID="thor-poc-bottom-input"
        />
        <Button variant="default" size="sm" onPress={send} testID="thor-poc-bottom-send">
          发送
        </Button>
      </View>
      <Button
        variant="default"
        size="md"
        style={styles.increment}
        textStyle={styles.incrementText}
        onPress={onIncrement}
        testID="thor-poc-bottom-increment"
      >
        {`${counter}  +1`}
      </Button>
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
  // Top-right corner, sized in dp so the acceptance taps have a known pixel target.
  increment: {
    position: "absolute",
    top: 40,
    right: 40,
    width: 200,
    height: 140,
    borderRadius: theme.borderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.accent,
  },
  composer: {
    position: "absolute",
    left: 40,
    right: 40,
    bottom: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[3],
  },
  input: {
    flex: 1,
    height: 56,
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    color: theme.colors.foreground,
    backgroundColor: theme.colors.surface1,
    fontSize: theme.fontSize.base,
  },
  keyLog: {
    alignItems: "center",
    gap: 2,
    minHeight: 120,
  },
  incrementText: {
    fontSize: theme.fontSize["2xl"],
    fontWeight: theme.fontWeight.bold,
  },
}));
