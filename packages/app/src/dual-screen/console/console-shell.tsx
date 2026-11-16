import { memo, useCallback, useEffect, useMemo } from "react";
import { type LayoutChangeEvent, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { RetainedPanel } from "@/components/retained-panel";
import { useTranslation } from "react-i18next";
import { PressHighlight } from "@/components/ui/press-highlight";
import { dualLog } from "../dual-screen-connection";
import { useBottomImeInset, useBottomSurfaceMetrics, useDualActive } from "../dual-screen-store";
import { ThorFocusScope, useThorFocusable } from "../focus/thor-focus-scope";
import { LowerScrollView, useLowerScrollReveal } from "../keys/lower-scroll-sink";
import { THOR_BOTTOM } from "../shared/thor-ui";
import { setBottomUpperAreaHeight } from "../speech/bottom-speech-layout";
import { ConsoleTabBar } from "./console-tabbar";
import { useConsoleFocusPage } from "./console-focus-page";
import { thorFocus } from "../focus/focus-store";
import { BottomNewWorkspacePage } from "./new-workspace-page";
import { useConsoleTabStore, type ConsoleTabId } from "./console-tab-store";
import { ApprovalTakeoverHost } from "./approval/approval-takeover-host";
import { BottomConversationPage } from "./conversation/bottom-conversation";
import { openBottomConversation } from "./conversation/open-conversation";
import { ConsoleNewAgentPicker } from "./new-agent-picker";
import { OpenUrlPrompt } from "./open-url-prompt";
import { startNewAgentDraft } from "./open-new-agent-draft";
import { HomeReminderRow, reminderRowFocusId } from "./home-reminder-row";
import { useConsoleReminders, consoleAlertTone, type ConsoleReminder } from "./reminders-model";
import { ConsoleWorkspacesTab } from "./console-workspaces-tab";
import { ConsoleStatusTab } from "./tabs/status-tab";
import { ConsoleUsageTab } from "./tabs/usage-tab";
import { ConsoleMoreTab } from "./tabs/more-tab";

const RetainedConsoleWorkspacesTab = memo(ConsoleWorkspacesTab);
const RetainedConsoleStatusTab = memo(ConsoleStatusTab);
const RetainedConsoleUsageTab = memo(ConsoleUsageTab);
const RetainedConsoleMoreTab = memo(ConsoleMoreTab);

function handleUpperAreaLayout(event: LayoutChangeEvent) {
  setBottomUpperAreaHeight(event.nativeEvent.layout.height);
}

/**
 * The lower screen's page area.
 *
 * Card R2-04: the page ends where the dock's own rail or input frame begins, because the dock lays
 * the shell out above the composer instead of reserving a guessed band for it. The old
 * `RESERVED_INPUT_AREA_MIN_HEIGHT` strip is gone: a constant cannot know how tall the rail or the
 * one-line composer is, and anything it reserved twice took the room the content needed.
 */
export function ConsoleShell() {
  const surface = useBottomSurfaceMetrics();
  const imeDp = useBottomImeInset();
  const dualActive = useDualActive();

  useEffect(
    () => () => {
      setBottomUpperAreaHeight(null);
      useConsoleTabStore.getState().resetVisitedTabs();
    },
    [],
  );

  const activeTab = useConsoleTabStore((state) => state.activeTab);
  const visitedTabs = useConsoleTabStore((state) => state.visitedTabs);
  const newWorkspace = useConsoleTabStore((state) => state.newWorkspace);
  const returnFocusId = useConsoleTabStore((state) => state.returnFocusId);
  const conversation = useConsoleTabStore((state) => state.conversation);
  const newAgentPicker = useConsoleTabStore((state) => state.newAgentPicker);
  const closeNewAgentPicker = useConsoleTabStore((state) => state.closeNewAgentPicker);
  const urlPrompt = useConsoleTabStore((state) => state.urlPrompt);
  const closeUrlPrompt = useConsoleTabStore((state) => state.closeUrlPrompt);
  const remindersResult = useConsoleReminders();

  // UX-v2 card R1-01: the cursor's remembered position belongs to this page; a switch drops it.
  useConsoleFocusPage();
  useEffect(() => {
    if (!returnFocusId || newWorkspace) return;
    thorFocus.restoreWhenRegistered(returnFocusId);
    useConsoleTabStore.getState().clearReturnFocus();
  }, [newWorkspace, returnFocusId]);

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

  // UX-v2 card S-01: the rows past the third are only counted here, so the row that counts them
  // hands the full list over to the status tab instead of opening one agent.
  const openStatusTab = useCallback(() => {
    useConsoleTabStore.getState().setActiveTab("status");
  }, []);

  /**
   * UX-v2 card T-04: the page's first stop. Only the input page has one wired by this card; every
   * other page falls back to the first element it registers (S-12 declares the rest).
   */
  const contentInitialFocusId =
    activeTab === "input" && remindersResult.displayReminders.length > 0
      ? reminderRowFocusId(remindersResult.displayReminders[0].id)
      : null;

  const renderTabContent = () => {
    if (newWorkspace) return <BottomNewWorkspacePage entry={newWorkspace} />;
    if (conversation) return <BottomConversationPage conversation={conversation} />;
    if (newAgentPicker) {
      // P2-UX D5: the workspace picked here is where the draft goes, and `startNewAgentDraft` also
      // leaves the lower editor on the tab that first instruction is typed into.
      return <ConsoleNewAgentPicker onSelect={startNewAgentDraft} onClose={closeNewAgentPicker} />;
    }
    if (urlPrompt) {
      // THOR(browser): the address typed here opens a browser tab on the upper screen (P2-15).
      return <OpenUrlPrompt onClose={closeUrlPrompt} />;
    }
    return (
      <ConsoleTabPanels
        activeTab={activeTab}
        visitedTabs={visitedTabs}
        remindersResult={remindersResult}
        onReminderPress={handleReminderPress}
        onOpenMoreReminders={openStatusTab}
      />
    );
  };

  return (
    <SafeAreaView
      style={styles.shell}
      edges={["top", "bottom", "left", "right"]}
      onLayout={handleUpperAreaLayout}
    >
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
      </ThorFocusScope>
    </SafeAreaView>
  );
}

interface ConsoleTabPanelsProps {
  activeTab: ConsoleTabId;
  visitedTabs: ReadonlySet<ConsoleTabId>;
  remindersResult: ReturnType<typeof useConsoleReminders>;
  onReminderPress: (reminder: ConsoleReminder) => void;
  onOpenMoreReminders: () => void;
}

/** Retains visited tab trees so switching tabs does not recreate their lists and subscriptions. */
const ConsoleTabPanels = memo(function ConsoleTabPanels({
  activeTab,
  visitedTabs,
  remindersResult,
  onReminderPress,
  onOpenMoreReminders,
}: ConsoleTabPanelsProps) {
  const inputTab = useMemo(
    () => (
      <ConsoleInputTab
        remindersResult={remindersResult}
        onReminderPress={onReminderPress}
        onOpenMoreReminders={onOpenMoreReminders}
      />
    ),
    [onOpenMoreReminders, onReminderPress, remindersResult],
  );
  const projectsTab = useMemo(() => <RetainedConsoleWorkspacesTab />, []);
  const statusTab = useMemo(() => <RetainedConsoleStatusTab />, []);
  const usageTab = useMemo(() => <RetainedConsoleUsageTab />, []);
  const moreTab = useMemo(() => <RetainedConsoleMoreTab />, []);

  return (
    <View style={styles.tabPanels} testID="console-tab-panels">
      {visitedTabs.has("input") ? (
        <RetainedPanel key="input" active={activeTab === "input"} testID="console-retained-input">
          {inputTab}
        </RetainedPanel>
      ) : null}
      {visitedTabs.has("projects") ? (
        <RetainedPanel
          key="projects"
          active={activeTab === "projects"}
          testID="console-retained-projects"
        >
          {projectsTab}
        </RetainedPanel>
      ) : null}
      {visitedTabs.has("status") ? (
        <RetainedPanel
          key="status"
          active={activeTab === "status"}
          testID="console-retained-status"
        >
          {statusTab}
        </RetainedPanel>
      ) : null}
      {visitedTabs.has("usage") ? (
        <RetainedPanel key="usage" active={activeTab === "usage"} testID="console-retained-usage">
          {usageTab}
        </RetainedPanel>
      ) : null}
      {visitedTabs.has("more") ? (
        <RetainedPanel key="more" active={activeTab === "more"} testID="console-retained-more">
          {moreTab}
        </RetainedPanel>
      ) : null}
    </View>
  );
});

interface ConsoleInputTabProps {
  remindersResult: ReturnType<typeof useConsoleReminders>;
  onReminderPress: (reminder: ConsoleReminder) => void;
  onOpenMoreReminders: () => void;
}

const ConsoleInputTab = memo(function ConsoleInputTab({
  remindersResult,
  onReminderPress,
  onOpenMoreReminders,
}: ConsoleInputTabProps) {
  if (remindersResult.totalCount === 0) {
    return <View style={styles.emptyContainer} testID="console-input-empty" />;
  }
  return (
    <LowerScrollView
      contentContainerStyle={styles.reminderScrollContent}
      style={styles.scrollView}
      testID="console-input-content"
    >
      <View style={styles.remindersList} testID="input-reminders-list">
        {remindersResult.displayReminders.map((reminder) => (
          <HomeReminderRow key={reminder.id} reminder={reminder} onPress={onReminderPress} />
        ))}
        {remindersResult.remainingCount > 0 ? (
          <MoreRemindersRow count={remindersResult.remainingCount} onPress={onOpenMoreReminders} />
        ) : null}
      </View>
    </LowerScrollView>
  );
});

/**
 * "There are N more" on the input page (UX-v2 card S-01).
 *
 * It replaces the old "+2" pill: the count keeps its place under the rows, aligned with their
 * titles, and pressing it is the one gesture that reaches the rest of them — the status tab lists
 * every reminder instead of the first three.
 */
function MoreRemindersRow({ count, onPress }: { count: number; onPress: () => void }) {
  const { t } = useTranslation();
  const scrollIntoView = useLowerScrollReveal();
  // UX-v2 card S-12: the count line is a stop of its own — A hands the rest of the list over to the
  // status tab, exactly as the press does.
  const focusable = useThorFocusable({
    id: MORE_REMINDERS_FOCUS_ID,
    onActivate: onPress,
    scrollIntoView,
    radius: ROW_RADIUS,
  });
  return (
    <PressHighlight
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      accessibilityRole="button"
      onPress={onPress}
      testID="more-reminders-row"
      style={styles.moreRemindersRow}
      highlightStyle={styles.moreRemindersHighlight}
    >
      <Text style={styles.moreRemindersText} numberOfLines={1}>
        {t("console.reminder.more", { count })}
      </Text>
    </PressHighlight>
  );
}

/** The cursor id of the "还有 N 条" line; a page's first stop is its first reminder instead. */
export const MORE_REMINDERS_FOCUS_ID = "console-input-more-reminders";

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 8;

/** Rows start their title after the status disc; the count line lines up with that column. */
const MORE_ROW_TEXT_INSET = THOR_BOTTOM.gutter + THOR_BOTTOM.statusDiscSize + THOR_BOTTOM.gutter;

const styles = StyleSheet.create((theme) => ({
  shell: {
    flex: 1,
    backgroundColor: theme.colors.surface0,
  },
  contentArea: {
    flex: 1,
    minHeight: 0,
  },
  tabPanels: {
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
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[4],
  },
  emptyContainer: {
    flex: 1,
  },
  remindersList: {
    flexDirection: "column",
    gap: theme.spacing[1],
  },
  moreRemindersRow: {
    height: THOR_BOTTOM.minTarget,
    justifyContent: "center",
    paddingLeft: MORE_ROW_TEXT_INSET,
    borderRadius: theme.borderRadius.lg,
  },
  moreRemindersHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  moreRemindersText: {
    // 卡片 R1-08: 这是一个链接行，不是列表行的次文字，尺寸留在上游的 `base`。
    fontSize: theme.fontSize.base,
    color: theme.colors.foregroundMuted,
  },
}));
