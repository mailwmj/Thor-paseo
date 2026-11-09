import { useCallback } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { PressHighlight } from "@/components/ui/press-highlight";
import { ProjectStatusIndicator } from "@/components/sidebar/project-leading-visual";
import { SidebarModelProvider } from "@/components/sidebar/sidebar-model";
import { SidebarFilterEmptyState } from "@/components/sidebar/empty-states";
import type { SidebarWorkspaceGroup } from "@/components/sidebar/sidebar-labels";
import { resolveSidebarWorkspacePrimaryLabel } from "@/components/sidebar/sidebar-workspace-title";
import { useAppSettings } from "@/hooks/use-settings";
import type { SidebarWorkspaceEntry } from "@/hooks/sidebar-workspaces-view-model";
import { useSessionStore } from "@/stores/session-store";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { THOR_BOTTOM, thorBottomType } from "../../shared/thor-ui";
import { useThorTimeAgo } from "../../shared/relative-time";
import { ConsoleWorkspaceMenuButton } from "../workspace-menu-button";
import { openBottomConversation } from "../conversation/open-conversation";
import { StatusBucketIcon } from "../status-bucket-icon";
import { useConsoleStatusModel } from "../status-model";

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
      onPress={handleWorkspacePress}
    />
  );

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
      testID="console-status-scroll"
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
  onPress,
}: {
  workspace: SidebarWorkspaceEntry;
  iconDataUri: string | null;
  selected: boolean;
  onPress: (workspace: SidebarWorkspaceEntry) => void;
}) {
  const { settings } = useAppSettings();
  const timeAgo = useThorTimeAgo(workspace.statusEnteredAt);
  const label = resolveSidebarWorkspacePrimaryLabel({
    workspace,
    workspaceTitleSource: settings.workspaceTitleSource,
  });
  const meta = [workspace.projectName, timeAgo].filter(Boolean).join(" · ");
  const handlePress = useCallback(() => onPress(workspace), [onPress, workspace]);

  return (
    <PressHighlight
      accessibilityRole="button"
      aria-selected={selected}
      onPress={handlePress}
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
          {label}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <ConsoleWorkspaceMenuButton
        workspace={workspace}
        selected={selected}
        testID={`console-status-menu-${workspace.workspaceKey}`}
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
