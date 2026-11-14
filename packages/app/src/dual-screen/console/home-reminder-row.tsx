import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import {
  ChevronRight,
  CircleAlert,
  CircleCheck,
  MessageCircleQuestion,
  ShieldQuestion,
} from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { PressHighlight } from "@/components/ui/press-highlight";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useThorFocusable } from "../focus/thor-focus-scope";
import { useLowerScrollReveal } from "../keys/lower-scroll-sink";
import { THOR_BOTTOM, thorBottomType } from "../shared/thor-ui";
import { useThorTimeAgo } from "../shared/relative-time";
import { consoleStatusWord } from "./agent-status-word";
import type { ConsoleReminder } from "./reminders-model";
import { ROW_MENU_HOLD_MS, useThorRowMenu } from "./row-menu";
import { ConsoleOpenOnTopMenuItem, ConsoleWorkspaceMenuButton } from "./workspace-menu-button";

/** The cursor id of a reminder row; the page's first stop is the first row's id. */
export function reminderRowFocusId(reminderId: string): string {
  return `reminder-${reminderId}`;
}

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 8;

interface HomeReminderRowProps {
  reminder: ConsoleReminder;
  onPress?: (reminder: ConsoleReminder) => void;
}

/**
 * One reminder on the input page (UX-v2 card S-01).
 *
 * The row answers "how urgent" and "how long ago" without being opened: a 28dp status disc carries
 * the state colour and glyph, the second line reads "project · status word · time", and the list
 * order puts whatever needs the user first. There is no border — a state that needs attention is
 * already the loudest thing on the row, and the design keeps outlines for the gamepad cursor.
 */
export function HomeReminderRow({ reminder, onPress }: HomeReminderRowProps) {
  const { t } = useTranslation();
  const timeAgo = useThorTimeAgo(reminder.timestamp);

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
  const focusId = reminderRowFocusId(reminder.id);
  // THOR(ux-11 C): the row's other press is its workspace's own menu, the one the sidebar's row has
  // behind the kebab. A reminder whose workspace this host does not know has no menu to open.
  const workspaceEntry = reminder.workspaceEntry ?? null;
  const handleOpenOnTop = useCallback(() => {
    navigateToAgent({
      serverId: reminder.serverId,
      agentId: reminder.agentId,
      workspaceId: reminder.workspaceId,
    });
  }, [reminder.agentId, reminder.serverId, reminder.workspaceId]);
  const scrollIntoView = useLowerScrollReveal();
  const focusable = useThorFocusable({
    id: focusId,
    onActivate: handlePress,
    // P2-33: X runs the same "send to the upper screen" the menu carries. A row without a workspace
    // has no menu and no item, so X has nothing to send there either.
    onOpenOnTop: workspaceEntry ? handleOpenOnTop : undefined,
    scrollIntoView,
    radius: ROW_RADIUS,
  });

  const menu = useThorRowMenu(focusId, workspaceEntry !== null);
  // The one item this screen adds sits at the head of the workspace's menu; the element is built
  // once per agent so the menu's prop is not a new element on every render.
  const extraItems = useMemo(
    () => (
      <ConsoleOpenOnTopMenuItem
        serverId={reminder.serverId}
        agentId={reminder.agentId}
        workspaceId={reminder.workspaceId}
        testID={`console-reminder-open-on-top-${reminder.id}`}
      />
    ),
    [reminder.agentId, reminder.id, reminder.serverId, reminder.workspaceId],
  );

  const statusWord = consoleStatusWord(reminder.bucket, reminder.needsInputKind, t);

  return (
    <PressHighlight
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      accessibilityRole="button"
      accessibilityLabel={`${reminder.agentName} ${statusWord.label}`}
      onPress={handlePress}
      onLongPress={workspaceEntry ? menu.openMenu : undefined}
      delayLongPress={ROW_MENU_HOLD_MS}
      testID={`home-reminder-row-${reminder.id}`}
      style={styles.row}
      highlightStyle={styles.rowHighlight}
    >
      <ReminderDisc bucket={reminder.bucket} needsInputKind={reminder.needsInputKind} />
      <View style={styles.contentColumn}>
        <Text style={styles.titleText} numberOfLines={1} testID={`reminder-title-${reminder.id}`}>
          {reminder.agentName}
        </Text>
        <View style={styles.metaRow} testID={`reminder-meta-${reminder.id}`}>
          {reminder.projectName ? (
            <>
              <Text style={[styles.metaText, styles.metaShrink]} numberOfLines={1}>
                {reminder.projectName}
              </Text>
              <Text style={styles.metaText}> · </Text>
            </>
          ) : null}
          <Text style={[styles.metaText, statusWordStyle(statusWord.colorKey)]} numberOfLines={1}>
            {statusWord.label}
          </Text>
          {timeAgo ? (
            <>
              <Text style={styles.metaText}> · </Text>
              <Text style={styles.metaText} numberOfLines={1}>
                {timeAgo}
              </Text>
            </>
          ) : null}
        </View>
      </View>
      <View style={styles.trailingSlot}>
        <ChevronRight
          size={styles.chevron.width}
          color={styles.chevron.color}
          strokeWidth={styles.strokeWidth.width}
        />
      </View>
      {workspaceEntry ? (
        <ConsoleWorkspaceMenuButton
          workspace={workspaceEntry}
          selected={false}
          testID={`console-reminder-menu-${reminder.id}`}
          open={menu.open}
          onOpenChange={menu.onOpenChange}
          extraItems={extraItems}
        />
      ) : null}
    </PressHighlight>
  );
}

function statusWordStyle(colorKey: ReturnType<typeof consoleStatusWord>["colorKey"]) {
  return styles[colorKey];
}

function ReminderDisc({
  bucket,
  needsInputKind,
}: {
  bucket: ConsoleReminder["bucket"];
  needsInputKind: ConsoleReminder["needsInputKind"];
}) {
  const { discStyle, iconColor, Icon } = reminderDiscAppearance(bucket, needsInputKind);
  return (
    <View style={[styles.disc, discStyle]} testID={`reminder-disc-${bucket}`}>
      <Icon
        size={styles.discIcon.width}
        color={iconColor.color}
        strokeWidth={styles.strokeWidth.width}
      />
    </View>
  );
}

function reminderDiscAppearance(
  bucket: ConsoleReminder["bucket"],
  needsInputKind: ConsoleReminder["needsInputKind"],
) {
  switch (bucket) {
    case "failed":
      return { discStyle: styles.discFailed, iconColor: styles.iconFailed, Icon: CircleAlert };
    case "attention":
      return {
        discStyle: styles.discAttention,
        iconColor: styles.iconAttention,
        Icon: CircleCheck,
      };
    default:
      return {
        discStyle: styles.discNeedsInput,
        iconColor: styles.iconNeedsInput,
        Icon: needsInputKind === "question" ? MessageCircleQuestion : ShieldQuestion,
      };
  }
}

const styles = StyleSheet.create((theme) => ({
  row: {
    minHeight: THOR_BOTTOM.reminderRowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingVertical: theme.spacing[1],
    // Transparent on purpose: the row is a line in a list, not a card (see the card's "无描边").
    backgroundColor: "transparent",
    borderRadius: ROW_RADIUS,
    gap: THOR_BOTTOM.gutter,
  },
  rowHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  disc: {
    width: THOR_BOTTOM.statusDiscSize,
    height: THOR_BOTTOM.statusDiscSize,
    borderRadius: theme.borderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  discNeedsInput: {
    backgroundColor: theme.colors.statusWarningTint,
  },
  discFailed: {
    backgroundColor: theme.colors.statusDangerTint,
  },
  discAttention: {
    backgroundColor: theme.colors.statusSuccessTint,
  },
  discIcon: {
    width: 18,
  },
  strokeWidth: {
    width: 1.5,
  },
  iconNeedsInput: {
    color: theme.colors.statusWarning,
  },
  iconFailed: {
    color: theme.colors.statusDanger,
  },
  iconAttention: {
    color: theme.colors.statusSuccess,
  },
  contentColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: theme.spacing[0.5],
  },
  titleText: {
    // 卡片 R1-08: 提醒行是一屏最多几条的大目标，字号留在 `glance`。
    fontSize: theme.fontSize[thorBottomType.glance],
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 0,
  },
  metaShrink: {
    flexShrink: 1,
  },
  metaText: {
    fontSize: theme.fontSize[thorBottomType.secondary],
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
  },
  statusWarning: {
    color: theme.colors.statusWarning,
  },
  statusDanger: {
    color: theme.colors.statusDanger,
  },
  statusSuccess: {
    color: theme.colors.statusSuccess,
  },
  statusDotRunning: {
    color: theme.colors.statusDotRunning,
  },
  foregroundMuted: {
    color: theme.colors.foregroundMuted,
  },
  trailingSlot: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  chevron: {
    width: theme.iconSize.md,
    color: theme.colors.foregroundMuted,
  },
}));
