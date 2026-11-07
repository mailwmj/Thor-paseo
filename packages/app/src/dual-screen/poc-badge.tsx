import { useCallback } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";
import { useThorPocStore } from "./poc-store";

/**
 * Floating counter on the top screen. Tapping it changes the same store the bottom screen reads,
 * which is the visible half of PoC question Q2.
 */
export function PocBadge() {
  const counter = useThorPocStore((state) => state.counter);
  const increment = useThorPocStore((state) => state.increment);
  const lastSent = useThorPocStore((state) => state.lastSent);
  const onPress = useCallback(() => increment(), [increment]);

  return (
    <View style={styles.container} pointerEvents="box-none">
      <View style={styles.stack}>
        <Button variant="outline" size="sm" onPress={onPress} testID="thor-poc-badge">
          {`PoC ${counter}`}
        </Button>
        {lastSent ? <Text style={styles.sent}>{`sent: ${lastSent}`}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    right: 16,
    bottom: 120,
  },
  stack: {
    alignItems: "flex-end",
    gap: 6,
  },
  sent: {
    color: "#9a9db0",
    fontSize: 12,
  },
});
