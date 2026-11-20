import { useCallback, useMemo } from "react";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { SidebarDisplayPreferencesMenu } from "@/components/sidebar/display-preferences/menu";
import { SidebarModelProvider, useSidebarModel } from "@/components/sidebar/sidebar-model";
import { SidebarWorkspaceList } from "@/components/sidebar-workspace-list";
import type { FocusScrollRow } from "@/components/ui/focus-scroll";
import {
  sidebarRowFocusId,
  type SidebarRowFocus,
  type SidebarRowFocusHook,
  type SidebarRowFocusInput,
} from "@/components/sidebar/sidebar-row-focus";
import type { SidebarWorkspaceEntry } from "@/hooks/use-sidebar-workspaces-list";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { latestTopLevelAgentId } from "@/workspace-tabs/latest-agent";
import { useThorFocusable } from "../focus/thor-focus-scope";
import { useLowerScrollSink } from "../keys/lower-scroll-sink";
import { openBottomConversation } from "./conversation/open-conversation";
import { useConsoleListScroll } from "./console-list-scroll";
import { ConsoleProjectNewWorkspaceMenuItem } from "./project-menu-item";
import { registerThorRowMenu } from "./row-menu";

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 8;

/**
 * THOR(ux-11): the cursor ids the shared sidebar rows register with. The prefix keeps this screen's
 * stops apart from the upper sidebar's, which draws the same rows in the other RN root.
 */
export function consoleRowFocusId(rowId: string): string {
  return `console-projects:${rowId}`;
}

/**
 * THOR(ux-11): the rows, "+" and "⋮" of the shared sidebar list, registered as this screen's cursor
 * stops. `SidebarWorkspaceList` takes this as a prop, so the sidebar itself registers nothing.
 *
 * `reveal` is the list's own scroller (card 2): the cross can walk past the fold, and a row it
 * landed on that nobody can see is a ring drawn on nothing.
 */
function createConsoleRowFocus(reveal: (row: FocusScrollRow) => void): SidebarRowFocusHook {
  return function useConsoleRowFocus(input: SidebarRowFocusInput): SidebarRowFocus {
    return useThorFocusable({
      id: consoleRowFocusId(input.id),
      onActivate: input.onActivate,
      radius: input.radius ?? ROW_RADIUS,
      scrollIntoView: reveal,
      // P2-30: a row's "+" and "⋮" are touch targets only now, so they are not stops at all.
      enabled: !isTouchOnlyRowControl(input.id),
    });
  };
}

/**
 * THOR(p2-30): the row parts the cross no longer walks onto.
 *
 * The user asked for the "+" and "⋮" to stay touch-only once ← → switch tabs: the pad now reaches
 * them through the row's menu instead. Keeping them out of the cursor is also what makes ↑ ↓ on
 * this page move at a usable speed — every stop is measured again on each press, and there were
 * three per row.
 */
export function isTouchOnlyRowControl(rowId: string): boolean {
  return TOUCH_ONLY_ROW_CONTROL_PREFIXES.some((prefix) => rowId.startsWith(prefix));
}

/** Built from the id builders, so a renamed prefix cannot silently bring the stops back. */
const TOUCH_ONLY_ROW_CONTROL_PREFIXES = [
  sidebarRowFocusId.projectNewWorkspace(""),
  sidebarRowFocusId.projectMenu(""),
  sidebarRowFocusId.workspaceMenu(""),
];

/**
 * "项目" tab (UX-v2 card S-03, UX-11 B): the sidebar's own workspace list, on the lower screen.
 *
 * Everything in it — the pinned section, the display menu, the project rows with their "+" and
 * "⋮", the workspace rows with their "⋮", the status headers — is the mobile sidebar's, so the two
 * screens show the same tree and share the same collapsed-sections store. Only two behaviours are
 * this screen's own: a pressed workspace row opens that workspace's conversation here instead of
 * moving the upper screen, and the rows take part in this screen's cursor.
 */
export function ConsoleWorkspacesTab() {
  return (
    <SidebarModelProvider>
      <ConsoleWorkspacesTabBody />
    </SidebarModelProvider>
  );
}

function ConsoleWorkspacesTabBody() {
  const model = useSidebarModel();
  // Card 2: the list's own scroller, and the reveal its rows register with the cursor.
  const { viewport, scrollRegion, reveal, scrollBy, viewportBox, canScroll } =
    useConsoleListScroll();
  const active = useRetainedPanelActive();
  // THOR(p2-33b): the right stick scrolls the list, and the box the list shows is where the ring
  // lands on the next press.
  useLowerScrollSink({ scrollBy, viewport: viewportBox, canScroll }, active);
  const rowFocus = useMemo(() => createConsoleRowFocus(reveal), [reveal]);
  // UX-11 B: a workspace row stands for its workspace's conversation, so the press opens the most
  // recently active top-level agent here. A workspace with no agent has no conversation to open, so
  // the upper screen switches to it exactly as it does from the sidebar.
  const handleWorkspacePress = useCallback((workspace: SidebarWorkspaceEntry) => {
    const agentId = latestTopLevelAgentId(workspace.workspaceKey);
    if (!agentId || !workspace.serverId) {
      navigateToWorkspace({ serverId: workspace.serverId, workspaceId: workspace.workspaceId });
      return;
    }
    openBottomConversation({
      serverId: workspace.serverId,
      agentId,
      workspaceId: workspace.workspaceId,
    });
  }, []);

  // THOR(p2-30): the cross no longer walks sideways to a row's "⋮", so holding A on the row opens
  // that menu. The row registers with its own id; the surface adds the prefix the cursor uses.
  const registerRowMenu = useCallback(
    (focusId: string, open: () => void) => registerThorRowMenu(consoleRowFocusId(focusId), open),
    [],
  );

  // THOR(p2-30): the pad reaches a project's actions through its "⋮" menu, so the "+"'s press goes
  // into that menu as an item. The list hands over the very callback its "+" runs.
  const projectMenuExtraItems = useCallback(
    ({
      projectViewKey,
      onNewWorkspace,
    }: {
      projectViewKey: string;
      onNewWorkspace: () => void;
    }) => (
      <ConsoleProjectNewWorkspaceMenuItem
        onSelect={onNewWorkspace}
        testID={`console-project-new-workspace-${projectViewKey}`}
      />
    ),
    [],
  );

  // The sidebar's own empty states speak to a sidebar (add a project, clear a filter). A console tab
  // with nothing to show is a blank page, which is what it was before the list moved here.
  if (model.projects.length === 0 && !model.hasProjectsBeforeFilter) {
    return <View style={styles.page} testID="console-tab-content-workspaces" />;
  }

  return (
    <View
      ref={viewport.ref}
      onLayout={viewport.onLayout}
      style={styles.page}
      testID="console-tab-content-workspaces"
    >
      <SidebarWorkspaceList
        workspaceGroups={model.workspaceGroups}
        projectIconTargets={model.projectIconTargets}
        pinnedGroups={model.pinnedGroups}
        pinnedWorkspaceEntries={model.pinnedWorkspaceEntries}
        projects={model.projects}
        hasProjectsBeforeFilter={model.hasProjectsBeforeFilter}
        hasActiveProjectFilter={model.resolvedProjectFilters.length > 0}
        workspaceEntriesByKey={model.workspaceEntriesByKey}
        collapsedProjectKeys={model.collapsedProjectKeys}
        onToggleProjectCollapsed={model.toggleProjectCollapsed}
        shortcutIndexByWorkspaceKey={model.shortcutModel.shortcutIndexByWorkspaceKey}
        groupMode={model.groupMode}
        listHeaderComponent={projectsSectionHeaderElement}
        workspacePressOverride={handleWorkspacePress}
        useRowFocus={rowFocus}
        projectMenuExtraItems={projectMenuExtraItems}
        registerRowMenu={registerRowMenu}
        scrollRegion={scrollRegion}
      />
    </View>
  );
}

/**
 * The display menu (filters and grouping) the sidebar puts beside its "Workspaces" heading. This
 * page needs the button, not a second heading: the tab already names the page.
 */
function ProjectsSectionHeader() {
  return (
    <View style={styles.sectionHeader}>
      <SidebarDisplayPreferencesMenu />
    </View>
  );
}

// Stable element, so the list's `listHeaderComponent` keeps its identity across renders (the
// sidebar hoists its own header for the same reason).
const projectsSectionHeaderElement = <ProjectsSectionHeader />;

const styles = StyleSheet.create((theme) => ({
  page: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: theme.spacing[2],
    height: theme.spacing[8],
  },
}));
