import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

/**
 * "Usage" tab placeholder (P2-23). P2-25 fills it with the upstream usage screen; the component
 * and its testID are the shared contract, so this file stays a bare container.
 */
export function ConsoleUsageTab() {
  return <View style={styles.container} testID="console-usage-tab" />;
}

const styles = StyleSheet.create(() => ({
  container: {
    flex: 1,
  },
}));
