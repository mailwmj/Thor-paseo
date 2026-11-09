import { useCallback } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { ChevronRight } from "lucide-react-native";
import { PressHighlight } from "@/components/ui/press-highlight";
import { getStatusDotColor } from "@/utils/status-dot-color";
import { STATUS_INDICATOR_FILLED_DOT_SIZE } from "@/utils/status-indicator-geometry";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useThorFocusable } from "../focus/thor-focus-scope";
import type { ConsoleReminder } from "./reminders-model";

/** The cursor id of a reminder row; the page's first stop is the first row's id. */
export function reminderRowFocusId(reminderId: string): string {
  return `reminder-${reminderId}`;
}

/** `theme.borderRadius.md`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 6;

interface HomeReminderRowProps {
  reminder: ConsoleReminder;
  onPress?: (reminder: ConsoleReminder) => void;
}

export function HomeReminderRow({ reminder, onPress }: HomeReminderRowProps) {
  const handlePress = useCallback(() => {
    if (onPress) {
      onPress(reminder);
      return;
    }
    navigateToAgent({
      serverId: reminder.serverId,
      agentId: reminder.agentId,
    });
  }, [reminder, onPress]);

  // UX-v2 card T-04: a reminder is one of the cursor's stops, and A opens it. The ring's radius
  // follows the row's own corners.
  const focusable = useThorFocusable({
    id: reminderRowFocusId(reminder.id),
    onActivate: handlePress,
    radius: ROW_RADIUS,
  });

  return (
    <PressHighlight
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      accessibilityRole="button"
      onPress={handlePress}
      testID={`home-reminder-row-${reminder.id}`}
      style={styles.row}
      highlightStyle={styles.rowHighlight}
    >
      <View style={styles.dotSlot}>
        <ReminderStatusDot bucket={reminder.bucket} />
      </View>
      <View style={styles.contentColumn}>
        <Text style={styles.titleText} numberOfLines={1}>
          {reminder.title}
        </Text>
        <Text style={styles.summaryText} numberOfLines={1}>
          {reminder.summary}
        </Text>
      </View>
      <View style={styles.trailingSlot}>
        <ChevronRight size={styles.chevron.width} color={styles.chevron.color} />
      </View>
    </PressHighlight>
  );
}

function ReminderStatusDot({ bucket }: { bucket: ConsoleReminder["bucket"] }) {
  const dotColor = getStatusDotColorStyle(bucket);
  return <View style={[styles.dot, dotColor]} testID={`reminder-dot-${bucket}`} />;
}

function getStatusDotColorStyle(bucket: ConsoleReminder["bucket"]) {
  if (bucket === "needs_input") return styles.dotNeedsInput;
  if (bucket === "failed") return styles.dotFailed;
  return styles.dotAttention;
}

const styles = StyleSheet.create((theme) => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 48,
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
  },
  rowHighlight: {
    backgroundColor: theme.colors.surface3,
  },
  dotSlot: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dot: {
    width: STATUS_INDICATOR_FILLED_DOT_SIZE,
    height: STATUS_INDICATOR_FILLED_DOT_SIZE,
    borderRadius: theme.borderRadius.full,
  },
  dotNeedsInput: {
    backgroundColor:
      getStatusDotColor({ theme, bucket: "needs_input" }) ?? theme.colors.statusWarning,
  },
  dotFailed: {
    backgroundColor: getStatusDotColor({ theme, bucket: "failed" }) ?? theme.colors.statusDanger,
  },
  dotAttention: {
    backgroundColor:
      getStatusDotColor({ theme, bucket: "attention" }) ?? theme.colors.statusSuccess,
  },
  contentColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: theme.spacing[0.5],
  },
  titleText: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
  },
  summaryText: {
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
  },
  trailingSlot: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  chevron: {
    width: theme.iconSize.sm,
    color: theme.colors.foregroundMuted,
  },
}));
