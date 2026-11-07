import { useCallback } from "react";
import { View } from "react-native";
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
  const onPress = useCallback(() => increment(), [increment]);

  return (
    <View style={styles.container} pointerEvents="box-none">
      <Button variant="outline" size="sm" onPress={onPress} testID="thor-poc-badge">
        {`PoC ${counter}`}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    right: 16,
    bottom: 120,
  },
});
