import { useCallback, useEffect } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { StatusBadge } from "@/components/ui/status-badge";
import { dualLog } from "../dual-screen-connection";
import { useBottomImeInset, useBottomSurfaceMetrics, useDualActive } from "../dual-screen-store";
import { ThorFocusScope } from "../focus/thor-focus-scope";
import { ConsoleTabBar } from "./console-tabbar";
import { useConsoleTabStore } from "./console-tab-store";
import { ApprovalTakeoverHost } from "./approval/approval-takeover-host";
import { BottomConversationPage } from "./conversation/bottom-conversation";
import { openBottomConversation } from "./conversation/open-conversation";
import { ConsoleNewAgentPicker } from "./new-agent-picker";
import { startNewAgentDraft } from "./open-new-agent-draft";
import { HomeReminderRow, reminderRowFocusId } from "./home-reminder-row";
import { useConsoleReminders, consoleAlertTone, type ConsoleReminder } from "./reminders-model";
import { ConsoleWorkspacesTab } from "./console-workspaces-tab";
import { ConsoleStatusTab } from "./tabs/status-tab";
import { ConsoleUsageTab } from "./tabs/usage-tab";
import { ConsoleMoreTab } from "./tabs/more-tab";

/**
 * Reserved height for the persistent composer dock introduced in P2-06.
 */
const RESERVED_INPUT_AREA_MIN_HEIGHT = 110;

export function ConsoleShell({
  showReservedInputArea = true,
}: {
  showReservedInputArea?: boolean;
}) {
  const surface = useBottomSurfaceMetrics();
  const imeDp = useBottomImeInset();
  const dualActive = useDualActive();

  const activeTab = useConsoleTabStore((state) => state.activeTab);
  const conversation = useConsoleTabStore((state) => state.conversation);
  const newAgentPicker = useConsoleTabStore((state) => state.newAgentPicker);
  const closeNewAgentPicker = useConsoleTabStore((state) => state.closeNewAgentPicker);
  const remindersResult = useConsoleReminders();

  // UX-v2 card T-02: the count badge only turns amber while something is actually waiting on the
  // user (a question or an approval) or has failed. Finished agents asking to be looked at are a
  // notification, not a claim on the user's attention.
  const alertTone = consoleAlertTone(remindersResult.reminders);

  useEffect(() => {
    if (!surface) return;
    dualLog(
      `bottom metrics hook epoch=${surface.generation} ` +
        `${surface.widthDp.toFixed(1)}x${surface.heightDp.toFixed(1)}dp @${surface.densityDpi}dpi`,
    );
  }, [surface]);

  useEffect(() => {
    dualLog(`bottom ime hook ${imeDp.toFixed(1)}dp`);
  }, [imeDp]);

  // P2-UX §3c: a reminder is a pointer at the agent's own conversation, which opens here and
  // leaves the upper screen where it is.
  const handleReminderPress = useCallback((reminder: ConsoleReminder) => {
    openBottomConversation({
      serverId: reminder.serverId,
      agentId: reminder.agentId,
      workspaceId: reminder.workspaceId,
    });
  }, []);

  /**
   * UX-v2 card T-04: the page's first stop. Only the input page has one wired by this card; every
   * other page falls back to the first element it registers (S-12 declares the rest).
   */
  const contentInitialFocusId =
    activeTab === "input" && remindersResult.displayReminders.length > 0
      ? reminderRowFocusId(remindersResult.displayReminders[0].id)
      : null;

  const renderInputTab = () => {
    if (remindersResult.totalCount === 0) {
      return <View style={styles.emptyContainer} testID="console-input-empty" />;
    }
    return (
      <ScrollView
        contentContainerStyle={styles.reminderScrollContent}
        style={styles.scrollView}
        testID="console-input-content"
      >
        <View style={styles.remindersList} testID="input-reminders-list">
          {remindersResult.displayReminders.map((reminder) => (
            <HomeReminderRow key={reminder.id} reminder={reminder} onPress={handleReminderPress} />
          ))}
          {remindersResult.remainingCount > 0 ? (
            <View style={styles.moreRemindersRow} testID="more-reminders-badge">
              <StatusBadge label={`+${remindersResult.remainingCount}`} variant="muted" size="sm" />
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
  };

  const renderTabContent = () => {
    if (conversation) {
      return <BottomConversationPage conversation={conversation} />;
    }
    if (newAgentPicker) {
      // P2-UX D5: the workspace picked here is where the draft goes, and `startNewAgentDraft` also
      // leaves the lower editor on the tab that first instruction is typed into.
      return <ConsoleNewAgentPicker onSelect={startNewAgentDraft} onClose={closeNewAgentPicker} />;
    }
    if (activeTab === "input") {
      return renderInputTab();
    }
    if (activeTab === "projects") {
      return <ConsoleWorkspacesTab />;
    }
    if (activeTab === "status") {
      return <ConsoleStatusTab />;
    }
    if (activeTab === "usage") {
      return <ConsoleUsageTab />;
    }
    return <ConsoleMoreTab />;
  };

  return (
    <SafeAreaView style={styles.shell} edges={["top", "bottom", "left", "right"]}>
      {/* UX-v2 card T-04: the cross moves between the tab bar and the page, and the root scope draws
          the ring over both so no page's clipping can cut it. */}
      <ThorFocusScope root>
        <ThorFocusScope group="tabbar" style={styles.tabBand}>
          <ConsoleTabBar
            alertCount={remindersResult.totalCount}
            alertTone={alertTone}
            activeTab={activeTab}
          />
        </ThorFocusScope>
        <ThorFocusScope group="content" initialFocusId={contentInitialFocusId}>
          <View style={styles.contentArea} testID="console-content-area">
            {renderTabContent()}
            {/* THOR(approval-takeover): drives the lower conversation and its card; renders nothing. */}
            <ApprovalTakeoverHost active={dualActive} />
          </View>
        </ThorFocusScope>
        {showReservedInputArea ? (
          <View style={styles.reservedInputArea} testID="console-reserved-input-area" />
        ) : null}
      </ThorFocusScope>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create((theme) => ({
  shell: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  contentArea: {
    flex: 1,
    minHeight: 0,
  },
  // The tab bar's band is exactly as tall as the bar; the cursor scope must not stretch.
  // `flexBasis: "auto"` is load-bearing: `ThorFocusScope`'s own style would otherwise leave the
  // shorthand's 0 basis in place, and a 0 basis with `flexGrow: 0` collapses the band to nothing —
  // the page then starts at the top of the surface and draws over the tab bar.
  tabBand: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: "auto",
  },
  scrollView: {
    flex: 1,
  },
  reminderScrollContent: {
    flexGrow: 1,
    padding: theme.spacing[4],
  },
  emptyContainer: {
    flex: 1,
  },
  remindersList: {
    flexDirection: "column",
    gap: theme.spacing[2],
  },
  moreRemindersRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: theme.spacing[1],
  },
  reservedInputArea: {
    minHeight: RESERVED_INPUT_AREA_MIN_HEIGHT,
    backgroundColor: theme.colors.surface1,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    flexShrink: 0,
  },
}));
