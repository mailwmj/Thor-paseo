import { useCallback, useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/hooks/use-settings";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { useProviderIcon } from "@/components/provider-icons";
import { SidebarSectionHeader } from "@/components/sidebar/sidebar-section-header";
import { SidebarWorkspaceRow } from "@/components/sidebar/sidebar-workspace-row";
import { SubagentListItem } from "@/subagents/subagent-list-item";
import { getStatusBucketLabel } from "@/hooks/sidebar-status-view-model";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { openPreferredWorkspaceTarget } from "@/workspace-tabs/open-beside";
import type { AgentAddress } from "@getpaseo/protocol/addresses";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import { density } from "@/styles/density";
import { openBottomConversation } from "./conversation/open-conversation";
import {
  isSubagentRowFocused,
  useConsoleWorkspacesModel,
  type ConsoleFocusedTarget,
  type ConsoleProjectItem,
  type ConsoleWorkspaceAgent,
  type ConsoleWorkspaceItem,
} from "./workspaces-model";

function getBucketBadgeVariant(bucket: SidebarStateBucket): StatusBadgeVariant {
  switch (bucket) {
    case "needs_input":
    case "attention":
      return "warning";
    case "failed":
      return "error";
    case "running":
    case "done":
    default:
      return "muted";
  }
}

export function ConsoleWorkspacesTab() {
  const model = useConsoleWorkspacesModel();

  if (model.projects.length === 0) {
    return <View style={styles.emptyContainer} testID="console-tab-content-workspaces" />;
  }

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
      testID="console-workspaces-scroll"
    >
      {model.projects.map((project) => (
        <ConsoleProjectSection
          key={project.id}
          project={project}
          focusedTarget={model.focusedTarget}
        />
      ))}
    </ScrollView>
  );
}

function ConsoleProjectSection({
  project,
  focusedTarget,
}: {
  project: ConsoleProjectItem;
  focusedTarget: ConsoleFocusedTarget | null;
}) {
  return (
    <View style={styles.projectSection} testID={`console-project-section-${project.id}`}>
      <SidebarSectionHeader
        title={project.displayName}
        testID={`console-project-header-${project.id}`}
      />
      <View style={styles.projectWorkspacesList}>
        {project.workspaces.map((workspace) => (
          <ConsoleWorkspaceBlock
            key={workspace.workspaceKey}
            workspaceItem={workspace}
            focusedTarget={focusedTarget}
          />
        ))}
      </View>
    </View>
  );
}

function ConsoleWorkspaceBlock({
  workspaceItem,
  focusedTarget,
}: {
  workspaceItem: ConsoleWorkspaceItem;
  focusedTarget: ConsoleFocusedTarget | null;
}) {
  const { workspace, serverId, workspaceKey, isSelected, agents } = workspaceItem;

  const handleWorkspacePress = useCallback(() => {
    navigateToWorkspace({ serverId, workspaceId: workspace.workspaceId });
  }, [serverId, workspace.workspaceId]);

  return (
    <View style={styles.workspaceBlock} testID={`console-workspace-block-${workspaceKey}`}>
      <SidebarWorkspaceRow
        workspace={workspace}
        selected={isSelected}
        shortcutNumber={null}
        showShortcutBadge={false}
        canCopyBranchName={workspace.projectKind === "git"}
        onPress={handleWorkspacePress}
      />

      {agents.length > 0 ? (
        <View style={styles.agentsList}>
          {agents.map((agentItem) => (
            <ConsoleAgentBlock
              key={agentItem.agent.id}
              agentItem={agentItem}
              workspaceId={workspace.workspaceId}
              workspaceKey={workspaceKey}
              focusedTarget={focusedTarget}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ConsoleAgentBlock({
  agentItem,
  workspaceId,
  workspaceKey,
  focusedTarget,
}: {
  agentItem: ConsoleWorkspaceAgent;
  workspaceId: string;
  workspaceKey: string;
  focusedTarget: ConsoleFocusedTarget | null;
}) {
  const { agent, serverId, bucket, isActive, subagents } = agentItem;
  const { t } = useTranslation();
  const openInSidePane = useSettings((settings) => settings.openInSidePane);
  const ProviderIcon = useProviderIcon(agent.provider, serverId);

  // P2-UX §3c: an agent row opens that agent's conversation on the lower screen; the upper
  // screen keeps whatever it was showing.
  const handleAgentPress = useCallback(() => {
    openBottomConversation({ serverId, agentId: agent.id, workspaceId });
  }, [serverId, agent.id, workspaceId]);

  const handleOpenSubagent = useCallback(
    (address: AgentAddress) => {
      navigateToAgent({
        serverId: address.serverId,
        agentId: address.agentId,
        workspaceId,
      });
    },
    [workspaceId],
  );

  const handleOpenProviderSubagent = useCallback(
    (parentAgentId: string, subagentId: string) => {
      openPreferredWorkspaceTarget({
        workspaceKey,
        target: { kind: "provider_subagent", parentAgentId, subagentId },
        source: "subagents",
        preferences: openInSidePane,
      });
    },
    [openInSidePane, workspaceKey],
  );

  const title = agent.title?.trim() || t("agentList.fallbackTitle");
  const accessibilityState = useMemo(() => ({ selected: isActive }), [isActive]);

  return (
    <View style={styles.agentBlock} testID={`console-agent-block-${agent.id}`}>
      <PressHighlight
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        aria-selected={isActive}
        onPress={handleAgentPress}
        testID={`console-agent-row-${agent.id}`}
        style={[styles.agentRow, isActive && styles.agentRowActive]}
      >
        <DensityIcon icon={ProviderIcon} size="md" color="foregroundMuted" />
        <Text style={[styles.agentTitle, isActive && styles.textActive]} numberOfLines={1}>
          {title}
        </Text>
        <StatusBadge
          label={getStatusBucketLabel(bucket, t)}
          variant={getBucketBadgeVariant(bucket)}
          size="xs"
        />
      </PressHighlight>

      {subagents.map((subagent) => (
        <SubagentListItem
          key={subagent.id}
          serverId={serverId}
          row={subagent}
          isActive={isSubagentRowFocused({
            row: subagent,
            serverId,
            workspaceId,
            focusedTarget,
          })}
          onOpenSubagent={handleOpenSubagent}
          onOpenProviderSubagent={handleOpenProviderSubagent}
          style={styles.subagentIndent}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[2],
    gap: theme.spacing[4],
  },
  emptyContainer: {
    flex: 1,
  },
  projectSection: {
    flexDirection: "column",
    gap: theme.spacing[1.5],
  },
  projectWorkspacesList: {
    flexDirection: "column",
    gap: theme.spacing[2],
  },
  // Interactive rows stay at least 8dp apart (P2-UX D6), including workspace → first agent.
  workspaceBlock: {
    flexDirection: "column",
    gap: theme.spacing[2],
  },
  agentsList: {
    flexDirection: "column",
    gap: theme.spacing[2],
    paddingLeft: theme.spacing[4],
  },
  agentBlock: {
    flexDirection: "column",
    gap: theme.spacing[2],
  },
  agentRow: {
    minHeight: density.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: theme.spacing[1.5],
    paddingHorizontal: theme.spacing[2],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing[2],
  },
  agentRowActive: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
  },
  subagentIndent: {
    marginLeft: theme.spacing[4],
  },
  agentTitle: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    fontSize: theme.fontSize.sm,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  textActive: {
    color: theme.colors.accent,
    fontWeight: theme.fontWeight.semibold,
  },
}));
