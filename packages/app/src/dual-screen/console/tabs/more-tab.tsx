import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";

/**
 * "More" tab placeholder (P2-23). P2-26 fills it with the entry list and the second-level pages,
 * reading `moreSubpage` from the console tab store; the component and its testID are the shared
 * contract, so this file stays a bare container.
 */
export function ConsoleMoreTab() {
  return <View style={styles.container} testID="console-more-tab" />;
}

const styles = StyleSheet.create(() => ({
  container: {
    flex: 1,
  },
}));
