import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StyleSheet } from "react-native-unistyles";
import { StatusBadge } from "@/components/ui/status-badge";
import { dualLog } from "../dual-screen-connection";
import { useBottomImeInset, useBottomSurfaceMetrics } from "../dual-screen-store";
import { ConsoleTabBar } from "./console-tabbar";
import { useConsoleTabStore, type ConsoleTabId } from "./console-tab-store";
import { HomeReminderRow } from "./home-reminder-row";
import { useConsoleReminders } from "./reminders-model";

interface ConsoleShellProps {
  forcedActiveTab?: ConsoleTabId;
}

export function ConsoleShell({ forcedActiveTab }: ConsoleShellProps = {}) {
  const surface = useBottomSurfaceMetrics();
  const imeDp = useBottomImeInset();

  const storeActiveTab = useConsoleTabStore((state) => state.activeTab);
  const activeTab = forcedActiveTab ?? storeActiveTab;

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

  return (
    <SafeAreaView style={styles.shell} edges={["top", "bottom", "left", "right"]}>
      <ConsoleTabBar alertCount={remindersResult.totalCount} activeTab={activeTab} />
      <View style={styles.contentArea}>
        {activeTab === "home" ? (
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
        ) : (
          <View style={styles.tabContentEmpty} testID={`console-tab-content-${activeTab}`} />
        )}
      </View>
      <View style={styles.reservedInputArea} testID="console-reserved-input-area" />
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
    minHeight: 110,
    backgroundColor: theme.colors.surface1,
    borderTopWidth: 1,
    borderColor: theme.colors.border,
    flexShrink: 0,
  },
}));
