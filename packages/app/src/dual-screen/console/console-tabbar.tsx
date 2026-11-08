import { useMemo } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { FolderTree, GitBranch, Home, Layers, Plus, type LucideIcon } from "lucide-react-native";
import { SegmentedControl, type SegmentedControlOption } from "@/components/ui/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import { useConsoleTabStore, type ConsoleTabId } from "./console-tab-store";

interface TabDescriptor {
  id: ConsoleTabId;
  labelKey:
    | "console.tabs.home"
    | "console.tabs.workspaces"
    | "console.tabs.files"
    | "console.tabs.newAgent"
    | "console.tabs.git";
  icon: LucideIcon;
}

const CONSOLE_TABS: readonly TabDescriptor[] = [
  { id: "home", labelKey: "console.tabs.home", icon: Home },
  { id: "workspaces", labelKey: "console.tabs.workspaces", icon: Layers },
  { id: "files", labelKey: "console.tabs.files", icon: FolderTree },
  { id: "new_agent", labelKey: "console.tabs.newAgent", icon: Plus },
  { id: "git", labelKey: "console.tabs.git", icon: GitBranch },
] as const;

interface ConsoleTabBarProps {
  alertCount?: number;
  activeTab?: ConsoleTabId;
  onTabChange?: (tab: ConsoleTabId) => void;
}

export function ConsoleTabBar({
  alertCount = 0,
  activeTab: activeTabProp,
  onTabChange,
}: ConsoleTabBarProps) {
  const { t } = useTranslation();
  const storeActiveTab = useConsoleTabStore((state) => state.activeTab);
  const setActiveTab = useConsoleTabStore((state) => state.setActiveTab);
  const currentTab = activeTabProp ?? storeActiveTab;

  const handleSelectTab = onTabChange ?? setActiveTab;

  const options = useMemo<SegmentedControlOption<ConsoleTabId>[]>(
    () =>
      CONSOLE_TABS.map((tab) => {
        const Icon = tab.icon;
        const isHome = tab.id === "home";
        return {
          value: tab.id,
          label: t(tab.labelKey),
          icon: ({ color, size }) => <Icon color={color} size={size} />,
          badge:
            isHome && alertCount > 0 ? (
              <StatusBadge
                variant="warning"
                size="xs"
                label={alertCount > 99 ? "99+" : String(alertCount)}
              />
            ) : undefined,
          testID: `console-tab-${tab.id}`,
        };
      }),
    [t, alertCount],
  );

  return (
    <View style={styles.tabBar} testID="console-tabbar-container">
      <SegmentedControl
        options={options}
        value={currentTab}
        onValueChange={handleSelectTab}
        size="md"
        style={styles.segmentedOverride}
        testID="console-tabbar"
      />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  tabBar: {
    backgroundColor: theme.colors.surface1,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[3],
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },
  segmentedOverride: {
    gap: theme.spacing[2],
  },
}));
