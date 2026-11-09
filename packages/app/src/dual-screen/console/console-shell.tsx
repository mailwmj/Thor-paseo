import { useCallback, useEffect } from "react";
import { ScrollView, View, type LayoutChangeEvent } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { StatusBadge } from "@/components/ui/status-badge";
import { dualLog } from "../dual-screen-connection";
import { useBottomImeInset, useBottomSurfaceMetrics, useDualActive } from "../dual-screen-store";
import { ConsoleTabBar } from "./console-tabbar";
import { useConsoleTabStore } from "./console-tab-store";
import { ApprovalTakeoverHost } from "./approval/approval-takeover-host";
import { HomeReminderRow } from "./home-reminder-row";
import { useConsoleReminders } from "./reminders-model";
import { ConsoleWorkspacesTab } from "./console-workspaces-tab";
import { ConsoleGitTab } from "./console-git-tab";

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
  const remindersResult = useConsoleReminders();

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

  // THOR(diag): A8 覆盖层诊断，合并前删除。
  const logShellLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { x, y, width, height } = event.nativeEvent.layout;
      dualLog(`approval shell root x=${x} y=${y} w=${width} h=${height} dual=${dualActive}`);
    },
    [dualActive],
  );
  const logContentAreaLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { x, y, width, height } = event.nativeEvent.layout;
      dualLog(
        `approval shell contentArea x=${x} y=${y} w=${width} h=${height} ` +
          `tab=${activeTab} dual=${dualActive}`,
      );
    },
    [activeTab, dualActive],
  );

  const renderTabContent = () => {
    if (activeTab === "home") {
      return (
        <ScrollView
          contentContainerStyle={styles.homeScrollContent}
          style={styles.homeScrollView}
          testID="console-home-content"
        >
          {remindersResult.totalCount > 0 ? (
            <View style={styles.remindersList} testID="home-reminders-list">
              {remindersResult.displayReminders.map((reminder) => (
                <HomeReminderRow key={reminder.id} reminder={reminder} />
              ))}
              {remindersResult.remainingCount > 0 ? (
                <View style={styles.moreRemindersRow} testID="more-reminders-badge">
                  <StatusBadge
                    label={`+${remindersResult.remainingCount}`}
                    variant="muted"
                    size="sm"
                  />
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.emptyContainer} testID="home-empty-container" />
          )}
        </ScrollView>
      );
    }
    if (activeTab === "workspaces") {
      return <ConsoleWorkspacesTab />;
    }
    if (activeTab === "git") {
      return <ConsoleGitTab />;
    }
    return <View style={styles.tabContentEmpty} testID={`console-tab-content-${activeTab}`} />;
  };

  return (
    <SafeAreaView
      style={styles.shell}
      edges={["top", "bottom", "left", "right"]}
      // THOR(diag): A8 覆盖层诊断，合并前删除。
      onLayout={logShellLayout}
    >
      <ConsoleTabBar alertCount={remindersResult.totalCount} activeTab={activeTab} />
      <View
        style={styles.contentArea}
        testID="console-content-area"
        // THOR(diag): A8 覆盖层诊断，合并前删除。
        onLayout={logContentAreaLayout}
      >
        {renderTabContent()}
        {/* THOR(approval-takeover): covers the tab content while a permission request is pending. */}
        <ApprovalTakeoverHost active={dualActive} />
      </View>
      {showReservedInputArea ? (
        <View style={styles.reservedInputArea} testID="console-reserved-input-area" />
      ) : null}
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
  homeScrollView: {
    flex: 1,
  },
  homeScrollContent: {
    flexGrow: 1,
    padding: theme.spacing[4],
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
  emptyContainer: {
    flex: 1,
  },
  tabContentEmpty: {
    flex: 1,
  },
  reservedInputArea: {
    minHeight: RESERVED_INPUT_AREA_MIN_HEIGHT,
    backgroundColor: theme.colors.surface1,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    flexShrink: 0,
  },
}));
