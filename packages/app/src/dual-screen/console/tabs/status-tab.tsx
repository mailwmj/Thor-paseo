import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

/**
 * "Status" tab placeholder (P2-23). P2-24 fills it with the sidebar's status grouping; the
 * component and its testID are the shared contract, so this file stays a bare container.
 */
export function ConsoleStatusTab() {
  return <View style={styles.container} testID="console-status-tab" />;
}

const styles = StyleSheet.create(() => ({
  container: {
    flex: 1,
  },
}));
