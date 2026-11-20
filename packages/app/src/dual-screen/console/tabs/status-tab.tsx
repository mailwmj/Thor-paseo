import { useCallback, useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useRetainedPanelActive } from "@/components/retained-panel";
import { useTranslation } from "react-i18next";
import { useFocusScroll, type FocusScrollRow } from "@/components/ui/focus-scroll";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ProjectStatusIndicator } from "@/components/sidebar/project-leading-visual";
import { SidebarModelProvider } from "@/components/sidebar/sidebar-model";
import { SidebarFilterEmptyState } from "@/components/sidebar/empty-states";
import type { SidebarWorkspaceGroup } from "@/components/sidebar/sidebar-labels";
import type { SidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { useSessionStore } from "@/stores/session-store";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useHosts, useHostRuntimeConnectionStatuses } from "@/runtime/host-runtime";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { THOR_BOTTOM, thorBottomType } from "../../shared/thor-ui";
import { useThorTimeAgo } from "../../shared/relative-time";
import { useThorFocusable } from "../../focus/thor-focus-scope";
import { useLowerScrollSink } from "../../keys/lower-scroll-sink";
import { ConsoleOpenOnTopMenuItem, ConsoleWorkspaceMenuButton } from "../workspace-menu-button";
import { openBottomConversation } from "../conversation/open-conversation";
import { ROW_MENU_HOLD_MS, useThorRowMenu } from "../row-menu";
import { StatusBucketIcon } from "../status-bucket-icon";
import { useConsoleStatusModel } from "../status-model";

/** The cursor id of one status row; the page's first stop is the first row's. */
export function statusRowFocusId(workspaceKey: string): string {
  return `console-status-focus-${workspaceKey}`;
}

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 8;

/** The first row the page draws: the pinned section first, then the first non-empty group's. */
function statusInitialRowKey(
  pinned: readonly SidebarWorkspaceEntry[],
  groups: readonly { rows: readonly SidebarWorkspaceEntry[] }[],
): string | null {
  const first = pinned[0] ?? groups[0]?.rows[0];
  return first?.workspaceKey ?? null;
}

/**
 * UX-v2 card R1-14: the host each row belongs to, or `null` when there is nothing to disambiguate.
 *
 * A user who is on the home machine and the work machine at once sees the same project name twice;
 * the host name is the only thing telling those rows apart. With one connected host it is noise.
 */
function useStatusHostLabels(): ReadonlyMap<string, string> | null {
  const hosts = useHosts();
  const serverIds = useMemo(() => hosts.map((host) => host.serverId), [hosts]);
  const connectionStatuses = useHostRuntimeConnectionStatuses(serverIds);
  return useMemo(() => {
    const connected = hosts.filter((host) => connectionStatuses.get(host.serverId) === "online");
    if (connected.length < 2) return null;
    return new Map(connected.map((host) => [host.serverId, host.label]));
  }, [connectionStatuses, hosts]);
}

/**
 * "状态" tab (UX-v2 card S-02): the sidebar's status grouping, drawn as the lower screen's own list.
 *
 * The grouping itself is still the sidebar's — `useConsoleStatusModel` hands over the same buckets
 * in the same order — but the rows and headers are Thor's: the screen only fits a two-line 64dp row,
 * and the group header has to carry a count so "how many are running" does not need counting by eye.
 */
export function ConsoleStatusTab() {
  return (
    <SidebarModelProvider groupModeOverride="status">
      <ConsoleStatusTabBody />
    </SidebarModelProvider>
  );
}

function ConsoleStatusTabBody() {
  const { t } = useTranslation();
  const model = useConsoleStatusModel();
  const visible = useVisibleWorkspace();
  const hostLabels = useStatusHostLabels();
  const { scrollRef, scrollProps, reveal, scrollBy, viewport, canScroll } = useFocusScroll();
  const active = useRetainedPanelActive();
  // THOR(p2-33b): the right stick scrolls this list, and the box it scrolls in is what decides
  // where the ring lands on the next press.
  useLowerScrollSink({ scrollBy, viewport, canScroll }, active);

  // P2-UX §3c: a status row opens its agent's conversation on this screen. The workspace's agent
  // is the one the sidebar already derives for that workspace's status.
  const handleWorkspacePress = useCallback((workspace: SidebarWorkspaceEntry) => {
    const serverId = workspace.serverId;
    if (!serverId) return;
    const agentId = useSessionStore
      .getState()
      .sessions[serverId]?.workspaceAgentActivity.get(workspace.workspaceId)?.agentId;
    if (!agentId) {
      navigateToWorkspace({ serverId, workspaceId: workspace.workspaceId });
      return;
    }
    openBottomConversation({ serverId, workspaceId: workspace.workspaceId, agentId });
  }, []);

  if (model.isEmpty) {
    return <View style={styles.empty} testID="console-tab-content-status" />;
  }
  if (model.filterEmpty) {
    return (
      <View style={styles.empty} testID="console-tab-content-status">
        <SidebarFilterEmptyState />
      </View>
    );
  }

  // A status group with nothing in it says nothing: its header would only take a line away from
  // the rows that do exist.
  const groups = model.groups.filter((group) => group.rows.length > 0);

  // UX-v2 card S-12: the rows are the page's stops and the first one is where the cursor starts.
  const initialRowKey = statusInitialRowKey(model.pinnedWorkspaces, groups);

  const renderRow = (workspace: SidebarWorkspaceEntry) => (
    <ConsoleStatusRow
      key={workspace.workspaceKey}
      workspace={workspace}
      iconDataUri={model.projectIconByProjectViewKey.get(workspace.projectViewKey) ?? null}
      selected={
        visible.ready &&
        visible.selection?.serverId === workspace.serverId &&
        visible.selection?.workspaceId === workspace.workspaceId
      }
      initial={workspace.workspaceKey === initialRowKey}
      reveal={reveal}
      onPress={handleWorkspacePress}
      hostLabels={hostLabels}
    />
  );

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
      testID="console-status-scroll"
      {...scrollProps}
    >
      {model.pinnedWorkspaces.length > 0 ? (
        <View style={styles.group} testID="console-status-pinned">
          <ConsoleGroupHeader
            bucket={null}
            testKey="pinned"
            label={t("sidebar.pinned.title")}
            count={model.pinnedWorkspaces.length}
          />
          {model.pinnedWorkspaces.map(renderRow)}
        </View>
      ) : null}
      {groups.map((group) => (
        <View key={group.key} style={styles.group} testID={`console-status-group-${group.key}`}>
          <ConsoleGroupHeader
            bucket={group.leading.bucket}
            testKey={group.key}
            label={group.label}
            count={group.rows.length}
          />
          {group.rows.map(renderRow)}
        </View>
      ))}
    </ScrollView>
  );
}

function ConsoleGroupHeader({
  bucket,
  testKey,
  label,
  count,
}: {
  /** `null` for the pinned section, which has no status of its own. */
  bucket: SidebarWorkspaceGroup["leading"]["bucket"] | null;
  testKey: string;
  label: string;
  count: number;
}) {
  return (
    <View style={styles.groupHeader} testID={`console-status-group-header-${testKey}`}>
      {bucket ? <StatusBucketIcon bucket={bucket} /> : null}
      <Text style={styles.groupLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.groupCount} testID={`console-status-group-count-${testKey}`}>
        {count}
      </Text>
    </View>
  );
}

function ConsoleStatusRow({
  workspace,
  iconDataUri,
  selected,
  initial,
  reveal,
  onPress,
  hostLabels,
}: {
  workspace: SidebarWorkspaceEntry;
  iconDataUri: string | null;
  selected: boolean;
  /** UX-v2 card S-12: this is the page's first stop. */
  initial: boolean;
  /** UX-v2 card R1-03: scrolls the whole row — with 16dp either side — into the page. */
  reveal: (row: FocusScrollRow) => void;
  onPress: (workspace: SidebarWorkspaceEntry) => void;
  /** UX-v2 card R1-14: non-null only when more than one host is connected. */
  hostLabels: ReadonlyMap<string, string> | null;
}) {
  const timeAgo = useThorTimeAgo(workspace.statusEnteredAt);
  // UX-v2 card R2-07: the title is the project, so a group of rows on the same project is still
  // readable — every main workspace's branch name is "main", which said nothing as a title. The
  // branch moves to the second line and is what tells two workspaces of one project apart.
  const title = workspace.projectName;
  const branchLabel = workspace.currentBranch ?? workspace.name;
  // UX-v2 card R1-14: the second line says "host · branch · time", and drops the branch when it
  // reads the same as the title (a project that names itself after its only branch).
  const hostLabel = hostLabels?.get(workspace.serverId ?? "") ?? null;
  const branch = branchLabel === title ? null : branchLabel;
  const meta = [hostLabel, branch, timeAgo].filter(Boolean).join(" · ");
  const handlePress = useCallback(() => onPress(workspace), [onPress, workspace]);
  const focusId = statusRowFocusId(workspace.workspaceKey);
  // The row's agent, for the one item this screen adds; the row press resolves the same agent, and
  // both read it from the same activity index so the two cannot name different agents.
  const agentId = useSessionStore((state) =>
    workspace.serverId
      ? (state.sessions[workspace.serverId]?.workspaceAgentActivity.get(workspace.workspaceId)
          ?.agentId ?? null)
      : null,
  );
  const serverId = workspace.serverId;
  // P2-33: X runs the same "send to the upper screen" the row's menu carries, and only when that
  // item exists.
  const handleOpenOnTop = useCallback(() => {
    if (!serverId || !agentId) return;
    navigateToAgent({ serverId, agentId, workspaceId: workspace.workspaceId });
  }, [agentId, serverId, workspace.workspaceId]);
  // UX-v2 card S-12: a row is one stop; A opens its agent's conversation like a tap does.
  const focusable = useThorFocusable({
    id: focusId,
    onActivate: handlePress,
    onOpenOnTop: agentId && serverId ? handleOpenOnTop : undefined,
    radius: ROW_RADIUS,
    initial,
    scrollIntoView: reveal,
  });

  // THOR(ux-11 C): the row's menu is the workspace's own, the one the kebab opens. A long press on
  // the row and the pad's A hold reach the same menu, so there is one list of actions, not two.
  const menu = useThorRowMenu(focusId);
  const extraItems = useMemo(
    () =>
      agentId && serverId ? (
        <ConsoleOpenOnTopMenuItem
          serverId={serverId}
          agentId={agentId}
          workspaceId={workspace.workspaceId}
          testID={`console-status-open-on-top-${workspace.workspaceKey}`}
        />
      ) : null,
    [agentId, serverId, workspace.workspaceId, workspace.workspaceKey],
  );

  return (
    <PressHighlight
      ref={focusable.ref}
      onLayout={focusable.onLayout}
      accessibilityRole="button"
      aria-selected={selected}
      onPress={handlePress}
      onLongPress={menu.openMenu}
      delayLongPress={ROW_MENU_HOLD_MS}
      testID={`console-status-row-${workspace.workspaceKey}`}
      style={styles.row}
      highlightStyle={styles.rowHighlight}
    >
      <ProjectStatusIndicator
        iconDataUri={iconDataUri}
        displayName={workspace.projectName}
        projectViewKey={workspace.projectViewKey}
        statusBucket={workspace.statusBucket}
        backdrop="surfaceSidebar"
        testID={`console-status-row-icon-${workspace.workspaceKey}`}
      />
      <View style={styles.rowColumn}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <ConsoleWorkspaceMenuButton
        workspace={workspace}
        selected={selected}
        testID={`console-status-menu-${workspace.workspaceKey}`}
        open={menu.open}
        onOpenChange={menu.onOpenChange}
        extraItems={extraItems}
      />
    </PressHighlight>
  );
}

const styles = StyleSheet.create((theme) => ({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: THOR_BOTTOM.gutter,
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[4],
    gap: theme.spacing[3],
  },
  empty: {
    flex: 1,
  },
  group: {
    flexDirection: "column",
  },
  groupHeader: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[2],
    gap: theme.spacing[1.5],
  },
  groupLabel: {
    fontSize: theme.fontSize[thorBottomType.label],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foregroundMuted,
  },
  groupCount: {
    fontSize: theme.fontSize[thorBottomType.label],
    color: theme.colors.foregroundMuted,
  },
  row: {
    minHeight: THOR_BOTTOM.rowHeightTwoLine,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: theme.spacing[2],
    paddingRight: theme.spacing[0.5],
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing[2],
  },
  rowHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  rowColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: theme.spacing[0.5],
  },
  rowTitle: {
    fontSize: theme.fontSize[thorBottomType.primary],
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
  },
  rowMeta: {
    fontSize: theme.fontSize[thorBottomType.secondary],
    color: theme.colors.foregroundMuted,
  },
}));
