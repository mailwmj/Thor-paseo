import { StyleSheet } from "react-native-unistyles";
import { CircleAlert, CircleCheck, CircleDot, CircleX } from "lucide-react-native";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";

/**
 * The leading glyph of a lower-screen status group header (UX-v2 card S-02).
 *
 * Same glyphs and colours the sidebar uses for its status groups, so the two screens read the same
 * at a glance; the size follows the lower screen's "one step up" icon size.
 */
export function StatusBucketIcon({ bucket }: { bucket: SidebarStateBucket }) {
  const size = styles.icon.width;
  const strokeWidth = styles.icon.strokeWidth;
  switch (bucket) {
    case "needs_input":
      return (
        <CircleAlert
          size={size}
          color={styles.needsInput.color}
          strokeWidth={strokeWidth}
          testID="status-group-icon-needs_input"
        />
      );
    case "failed":
      return (
        <CircleX
          size={size}
          color={styles.failed.color}
          strokeWidth={strokeWidth}
          testID="status-group-icon-failed"
        />
      );
    case "running":
      return (
        <CircleDot
          size={size}
          color={styles.running.color}
          strokeWidth={strokeWidth}
          testID="status-group-icon-running"
        />
      );
    case "attention":
      return (
        <CircleCheck
          size={size}
          color={styles.attention.color}
          strokeWidth={strokeWidth}
          testID="status-group-icon-attention"
        />
      );
    case "done":
      return (
        <CircleCheck
          size={size}
          color={styles.done.color}
          strokeWidth={strokeWidth}
          testID="status-group-icon-done"
        />
      );
  }
}

const styles = StyleSheet.create((theme) => ({
  icon: {
    width: theme.iconSize.md,
    strokeWidth: 1.5,
  },
  needsInput: {
    color: theme.colors.statusWarning,
  },
  failed: {
    color: theme.colors.statusDanger,
  },
  running: {
    color: theme.colors.statusDotRunning,
  },
  attention: {
    color: theme.colors.statusSuccess,
  },
  done: {
    color: theme.colors.foregroundMuted,
  },
}));
