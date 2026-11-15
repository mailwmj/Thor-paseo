import { useCallback, useEffect, useMemo } from "react";
import { View } from "react-native";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import {
  Activity,
  CircleGauge,
  Ellipsis,
  Layers,
  MessageSquare,
  Plus,
  type LucideIcon,
} from "lucide-react-native";
import { SegmentedControl, type SegmentedControlOption } from "@/components/ui/segmented-control";
import { StatusBadge } from "@/components/ui/status-badge";
import { ToolbarButton } from "@/components/ui/pane-content-toolbar";
import {
  iconButtonChromeGlyphSize,
  mutedIconColorMapping,
} from "@/components/ui/icon-button-chrome";
import { useVisibleWorkspace } from "../shared/visible-workspace";
import { THOR_BOTTOM } from "../shared/thor-ui";
import { thorFocus } from "../focus/focus-store";
import { useThorFocusRegistration } from "../focus/thor-focus-scope";
import { useConsoleTabStore, type ConsoleTabId } from "./console-tab-store";
import { startNewAgentFromConsole } from "./open-new-agent-draft";

interface TabDescriptor {
  id: ConsoleTabId;
  labelKey:
    | "console.tabs.input"
    | "console.tabs.projects"
    | "console.tabs.status"
    | "console.tabs.usage"
    | "console.tabs.more";
  icon: LucideIcon;
}

const CONSOLE_TABS: readonly TabDescriptor[] = [
  { id: "input", labelKey: "console.tabs.input", icon: MessageSquare },
  { id: "projects", labelKey: "console.tabs.projects", icon: Layers },
  { id: "status", labelKey: "console.tabs.status", icon: Activity },
  { id: "usage", labelKey: "console.tabs.usage", icon: CircleGauge },
  { id: "more", labelKey: "console.tabs.more", icon: Ellipsis },
] as const;

const ThemedPlus = withUnistyles(Plus);

interface ConsoleTabBarProps {
  alertCount?: number;
  /**
   * Tone of the "input" count badge. It is `warning` while at least one reminder waits on the user
   * or has failed, and neutral when the count is only finished agents asking to be looked at
   * (UX-v2 card T-02).
   */
  alertTone?: "warning" | "muted";
  activeTab?: ConsoleTabId;
  onTabChange?: (tab: ConsoleTabId) => void;
}

const TAB_SEGMENT_PILL = {
  segmentHeight: THOR_BOTTOM.tabSegmentHeight,
  pillHeight: THOR_BOTTOM.tabSelectedHeight,
  paddingHorizontal: THOR_BOTTOM.tabSelectedPaddingHorizontal,
} as const;

export function ConsoleTabBar({
  alertCount = 0,
  alertTone = "muted",
  activeTab: activeTabProp,
  onTabChange,
}: ConsoleTabBarProps) {
  const { t } = useTranslation();
  const storeActiveTab = useConsoleTabStore((state) => state.activeTab);
  const setActiveTab = useConsoleTabStore((state) => state.setActiveTab);
  const moreSubpage = useConsoleTabStore((state) => state.moreSubpage);
  const setMoreSubpage = useConsoleTabStore((state) => state.setMoreSubpage);
  const currentTab = activeTabProp ?? storeActiveTab;

  const handleSelectTab = onTabChange ?? setActiveTab;

  // A segment press that lands on the tab already shown does not change the tab value, so the
  // store never resets the subpage and the user stays inside it. P2-UX 3b: pressing "more" again
  // is the way back to the entry list; every other tab keeps upstream behaviour (nothing).
  const handleSelectedPress = useCallback(() => {
    if (currentTab !== "more" || moreSubpage === null) return;
    setMoreSubpage(null);
  }, [currentTab, moreSubpage, setMoreSubpage]);

  // UX-v2 card T-04: the cross moves between the segments, and moving onto one selects it — that is
  // "← → directly switch tabs, focus follows". ``↑`` from the page lands on the tab on screen.
  useEffect(() => {
    thorFocus.declareInitial("tabbar", tabFocusId(currentTab));
  }, [currentTab]);
  const focusHandlers = useMemo(
    () =>
      CONSOLE_TABS.map((tab) => ({
        id: tabFocusId(tab.id),
        select: () => handleSelectTab(tab.id),
      })),
    [handleSelectTab],
  );
  const handleSegmentRect = useCallback(
    (value: ConsoleTabId, rect: { x: number; y: number; width: number; height: number }) => {
      thorFocus.setRect(tabFocusId(value), rect);
    },
    [],
  );

  const options = useMemo<SegmentedControlOption<ConsoleTabId>[]>(
    () =>
      CONSOLE_TABS.map((tab) => {
        const Icon = tab.icon;
        const isInput = tab.id === "input";
        return {
          value: tab.id,
          label: t(tab.labelKey),
          icon: ({ color, size }) => <Icon color={color} size={size} />,
          badge:
            isInput && alertCount > 0 ? (
              <StatusBadge
                variant={alertTone}
                size="xs"
                label={alertCount > 99 ? "99+" : String(alertCount)}
              />
            ) : undefined,
          testID: `console-tab-${tab.id}`,
        };
      }),
    [t, alertCount, alertTone],
  );

  return (
    <View style={styles.tabBar} testID="console-tabbar-container">
      {focusHandlers.map((segment) => (
        <ThorTabSegment key={segment.id} id={segment.id} select={segment.select} />
      ))}
      <SegmentedControl
        options={options}
        value={currentTab}
        onValueChange={handleSelectTab}
        onSelectedPress={handleSelectedPress}
        onSegmentRect={handleSegmentRect}
        segmentPill={TAB_SEGMENT_PILL}
        size="md"
        style={styles.segmentedOverride}
        testID="console-tabbar"
      />
      <AddAgentButton />
    </View>
  );
}

/** The cursor id of a tab's segment; the ring and the store both key off it. */
function tabFocusId(tab: ConsoleTabId): string {
  return `console-tab-focus-${tab}`;
}

/**
 * Keeps tab-segment focus registration beside `SegmentedControl`: `SegmentedControl` renders
 * the 44dp `Pressable` touch targets (respecting `no-raw-pressable` and upstream hover/a11y)
 * and measures the visible 32dp inner pill via `onSegmentRect` -> `thorFocus.setRect`, which
 * avoids registering duplicate focus targets or wrapping upstream views.
 */
function ThorTabSegment({ id, select }: { id: string; select: () => void }) {
  useThorFocusRegistration({
    id,
    onActivate: select,
    // Moving onto a segment selects its tab, which is what makes ← → switch tabs.
    onFocus: select,
    // Follow the visible inner pill (`tabSelectedHeight`), with a thin 1dp stroke and no
    // stacked `interactionHighlight` layer over `surface3`.
    radius: THOR_BOTTOM.tabSelectedHeight / 2,
    shape: "pill",
    highlight: false,
    ringWidth: THOR_BOTTOM.tabFocusRingWidth,
  });
  return null;
}

/**
 * The "+" at the end of the tab bar. A new agent is an upper-screen draft tab (P2-UX D5), so this
 * reuses the upstream "new agent" path and parks the lower screen on its input surface. With no
 * workspace on the upper screen there is nowhere to put the draft, so the lower screen asks which
 * one first (card step 1); the draft then opens from the picker's own answer.
 */
function AddAgentButton() {
  const { t } = useTranslation();
  const selection = useVisibleWorkspace().selection;
  const label = t("console.tabs.newAgent");

  // The same entry Start uses (P2-UX §4): the conversation page steps aside, then the draft or the
  // workspace picker.
  const handlePress = useCallback(() => {
    startNewAgentFromConsole(selection);
  }, [selection]);

  return (
    <ToolbarButton label={label} onPress={handlePress} round testID="console-tab-new-agent">
      <ThemedPlus
        size={iconButtonChromeGlyphSize("small")}
        strokeWidth={1.5}
        uniProps={mutedIconColorMapping}
      />
    </ToolbarButton>
  );
}

const styles = StyleSheet.create((theme) => ({
  tabBar: {
    // UX-v2 card T-02: 52dp total, the 1px baseline included, so the line below the tab bar lands
    // where the cards say it should on every page.
    height: THOR_BOTTOM.tabBarHeight,
    backgroundColor: theme.colors.surface1,
    borderBottomWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
    paddingHorizontal: THOR_BOTTOM.gutter,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    flexShrink: 0,
  },
  segmentedOverride: {
    gap: theme.spacing[2],
    marginRight: "auto",
    // Keep the row at the 44dp touch target height while `segmentPill` centers the shorter
    // 32dp visible pill inside each pressable.
    height: THOR_BOTTOM.tabSegmentHeight,
    alignItems: "center",
  },
}));
