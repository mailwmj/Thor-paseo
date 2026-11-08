import { memo, useCallback } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { FolderTree, GitBranch, Home, Layers, Plus, type LucideIcon } from "lucide-react-native";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useConsoleTabStore, type ConsoleTabId } from "./console-tab-store";

interface TabDescriptor {
  id: ConsoleTabId;
  label: string;
  icon: LucideIcon;
}

const CONSOLE_TABS: readonly TabDescriptor[] = [
  { id: "home", label: "首页", icon: Home },
  { id: "workspaces", label: "工作区", icon: Layers },
  { id: "files", label: "文件", icon: FolderTree },
  { id: "new_agent", label: "新建 agent", icon: Plus },
  { id: "git", label: "Git", icon: GitBranch },
] as const;

const SELECTED_ACCESSIBILITY_STATE = { selected: true } as const;
const UNSELECTED_ACCESSIBILITY_STATE = { selected: false } as const;

interface ConsoleTabBarProps {
  alertCount?: number;
  activeTab?: ConsoleTabId;
  onTabChange?: (tab: ConsoleTabId) => void;
}

interface ConsoleTabItemProps {
  id: ConsoleTabId;
  label: string;
  icon: LucideIcon;
  isSelected: boolean;
  showBadge: boolean;
  alertCount: number;
  onSelect: (id: ConsoleTabId) => void;
}

const ConsoleTabItem = memo(function ConsoleTabItem({
  id,
  label,
  icon: IconComponent,
  isSelected,
  showBadge,
  alertCount,
  onSelect,
}: ConsoleTabItemProps) {
  const handlePress = useCallback(() => {
    onSelect(id);
  }, [id, onSelect]);

  const accessibilityState = isSelected
    ? SELECTED_ACCESSIBILITY_STATE
    : UNSELECTED_ACCESSIBILITY_STATE;

  return (
    <PressHighlight
      accessibilityRole="tab"
      accessibilityState={accessibilityState}
      testID={`console-tab-${id}`}
      onPress={handlePress}
      style={isSelected ? styles.tabItemSelected : styles.tabItem}
      highlightStyle={styles.tabItemHighlight}
    >
      <IconComponent
        size={16}
        color={isSelected ? styles.iconSelected.color : styles.iconMuted.color}
      />
      <Text style={isSelected ? styles.tabLabelSelected : styles.tabLabel} numberOfLines={1}>
        {label}
      </Text>
      {showBadge ? (
        <View style={styles.badge} testID="tab-home-badge">
          <Text style={styles.badgeText}>{alertCount > 99 ? "99+" : alertCount}</Text>
        </View>
      ) : null}
    </PressHighlight>
  );
});

export function ConsoleTabBar({
  alertCount = 0,
  activeTab: activeTabProp,
  onTabChange,
}: ConsoleTabBarProps) {
  const storeActiveTab = useConsoleTabStore((state) => state.activeTab);
  const setActiveTab = useConsoleTabStore((state) => state.setActiveTab);
  const currentTab = activeTabProp ?? storeActiveTab;

  const handleSelectTab = useCallback(
    (tabId: ConsoleTabId) => {
      if (onTabChange) {
        onTabChange(tabId);
      } else {
        setActiveTab(tabId);
      }
    },
    [onTabChange, setActiveTab],
  );

  return (
    <View style={styles.tabBar} testID="console-tabbar">
      {CONSOLE_TABS.map((tab) => (
        <ConsoleTabItem
          key={tab.id}
          id={tab.id}
          label={tab.label}
          icon={tab.icon}
          isSelected={tab.id === currentTab}
          showBadge={tab.id === "home" && alertCount > 0}
          alertCount={alertCount}
          onSelect={handleSelectTab}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  tabBar: {
    height: 52,
    backgroundColor: theme.colors.surface1,
    borderBottomWidth: 1,
    borderColor: theme.colors.border,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[3],
    gap: theme.spacing[2],
    flexShrink: 0,
  },
  tabItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.full,
    backgroundColor: "transparent",
    gap: theme.spacing[1.5],
  },
  tabItemSelected: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.surface3,
    gap: theme.spacing[1.5],
  },
  tabItemHighlight: {
    backgroundColor: theme.colors.surface2,
  },
  tabLabel: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
  },
  tabLabelSelected: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
  },
  iconMuted: {
    color: theme.colors.foregroundMuted,
  },
  iconSelected: {
    color: theme.colors.foreground,
  },
  badge: {
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.statusDotWarning,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.bold,
    color: theme.colors.surface0,
    lineHeight: 14,
  },
}));
