import type { ReactNode } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { Button } from "@/components/ui/button";

/**
 * THOR(p2-31) item 2: the editor area of the "New workspace" route.
 *
 * P2-UX.md §3a-5: a new agent is a draft tab and the draft's editor is the lower screen's composer, so
 * the dual-screen top screen must not draw a second one. It keeps the setup fields and gains the action
 * that creates the workspace; the first instruction is typed below, into the draft tab the created
 * workspace lands on. Single-screen and ordinary builds get the composer they always had.
 *
 * A component of its own so the branch is what the test renders, and so the action it adds stays out
 * of the screen's own branch count.
 */
export function NewWorkspaceEditorArea({
  dualTop,
  createLabel,
  pending,
  createTestID,
  onCreate,
  children,
}: {
  /** True only on the dual-screen top screen with the switch on. */
  dualTop: boolean;
  createLabel: string;
  pending: boolean;
  createTestID: string;
  onCreate: () => void;
  /** Upstream's composer, docked with the setup fields around it. */
  children: ReactNode;
}): ReactNode {
  if (!dualTop) return children;
  return (
    <View style={styles.row}>
      <Button variant="default" onPress={onCreate} loading={pending} testID={createTestID}>
        {createLabel}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  // The action sits where the composer was: same offset from the setup fields above it.
  row: {
    flexDirection: "row",
    justifyContent: "flex-end",
    paddingHorizontal: theme.spacing[6],
    paddingBottom: theme.spacing[4],
  },
}));
