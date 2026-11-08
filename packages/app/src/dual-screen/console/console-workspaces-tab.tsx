import { useCallback } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { GitBranch } from "lucide-react-native";
import { PressHighlight } from "@/components/ui/press-highlight";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { useProviderIcon } from "@/components/provider-icons";
import { SidebarSectionHeader } from "@/components/sidebar/sidebar-section-header";
import { getStatusBucketLabel } from "@/hooks/sidebar-status-view-model";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import {
  useConsoleWorkspacesModel,
  type ConsoleProjectItem,
  type ConsoleWorkspaceAgent,
  type ConsoleWorkspaceItem,
  type ConsoleWorkspaceSubagent,
} from "./workspaces-model";

function getBucketBadgeVariant(bucket: SidebarStateBucket): StatusBadgeVariant {
  switch (bucket) {
    case "needs_input":
      return "warning";
    case "failed":
      return "error";
    case "attention":
      return "warning";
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
        <ConsoleProjectSection key={project.id} project={project} />
      ))}
    </ScrollView>
  );
}

function ConsoleProjectSection({ project }: { project: ConsoleProjectItem }) {
  return (
    <View style={styles.projectSection} testID={`console-project-section-${project.id}`}>
      <SidebarSectionHeader
        title={project.displayName}
        testID={`console-project-header-${project.id}`}
      />
      <View style={styles.projectWorkspacesList}>
        {project.workspaces.map((workspace) => (
          <ConsoleWorkspaceBlock key={workspace.workspaceKey} workspaceItem={workspace} />
        ))}
      </View>
    </View>
  );
}

function ConsoleWorkspaceBlock({ workspaceItem }: { workspaceItem: ConsoleWorkspaceItem }) {
  const { workspace, serverId, workspaceKey, bucket, isSelected, agents } = workspaceItem;
  const { t } = useTranslation();

  const handleWorkspacePress = useCallback(() => {
    navigateToWorkspace({
      serverId,
      workspaceId: workspace.id,
    });
  }, [serverId, workspace.id]);

  const badgeVariant = getBucketBadgeVariant(bucket);
  const badgeLabel = getStatusBucketLabel(bucket, t);

  return (
    <View style={styles.workspaceBlock} testID={`console-workspace-block-${workspaceKey}`}>
      <PressHighlight
        accessibilityRole="button"
        onPress={handleWorkspacePress}
        testID={`console-workspace-row-${workspaceKey}`}
        style={[styles.workspaceRow, isSelected && styles.workspaceRowSelected]}
        highlightStyle={styles.rowHighlight}
      >
        <View style={styles.rowLeft}>
          <GitBranch size={styles.icon.width} color={styles.icon.color} />
          <Text
            style={[styles.workspaceTitle, isSelected && styles.textSelected]}
            numberOfLines={1}
          >
            {workspace.name}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <StatusBadge label={badgeLabel} variant={badgeVariant} size="xs" />
        </View>
      </PressHighlight>

      {agents.length > 0 ? (
        <View style={styles.agentsList}>
          {agents.map((agent) => (
            <ConsoleAgentBlock key={agent.agent.id} agentItem={agent} workspaceId={workspace.id} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ConsoleAgentBlock({
  agentItem,
  workspaceId,
}: {
  agentItem: ConsoleWorkspaceAgent;
  workspaceId: string;
}) {
  const { agent, serverId, bucket, isActive, subagents, providerSubagents } = agentItem;
  const { t } = useTranslation();
  const ProviderIcon = useProviderIcon(agent.provider, serverId);

  const handleAgentPress = useCallback(() => {
    navigateToAgent({
      serverId,
      agentId: agent.id,
      workspaceId,
    });
  }, [serverId, agent.id, workspaceId]);

  const badgeVariant = getBucketBadgeVariant(bucket);
  const badgeLabel = getStatusBucketLabel(bucket, t);

  return (
    <View style={styles.agentBlock} testID={`console-agent-block-${agent.id}`}>
      <PressHighlight
        accessibilityRole="button"
        onPress={handleAgentPress}
        testID={`console-agent-row-${agent.id}`}
        style={[styles.agentRow, isActive && styles.agentRowActive]}
        highlightStyle={styles.rowHighlight}
      >
        <View style={styles.rowLeft}>
          <View style={styles.providerIconBox}>
            <ProviderIcon size={styles.icon.width} color={styles.icon.color} />
          </View>
          <Text style={[styles.agentTitle, isActive && styles.textActive]} numberOfLines={1}>
            {agent.title || agent.id}
          </Text>
        </View>
        <View style={styles.rowRight}>
          <StatusBadge label={badgeLabel} variant={badgeVariant} size="xs" />
        </View>
      </PressHighlight>

      {subagents.map((sub) => (
        <ConsoleSubagentRow key={sub.id} subagent={sub} workspaceId={workspaceId} />
      ))}

      {providerSubagents.map((provSub) => (
        <ConsoleProviderSubagentRow key={provSub.id} subagent={provSub} />
      ))}
    </View>
  );
}

function ConsoleSubagentRow({
  subagent,
  workspaceId,
}: {
  subagent: ConsoleWorkspaceSubagent;
  workspaceId: string;
}) {
  const { t } = useTranslation();
  const ProviderIcon = useProviderIcon(subagent.provider, subagent.serverId);

  const handlePress = useCallback(() => {
    navigateToAgent({
      serverId: subagent.serverId,
      agentId: subagent.id,
      workspaceId,
    });
  }, [subagent.serverId, subagent.id, workspaceId]);

  const badgeVariant = getBucketBadgeVariant(subagent.bucket);
  const badgeLabel = getStatusBucketLabel(subagent.bucket, t);

  return (
    <PressHighlight
      accessibilityRole="button"
      onPress={handlePress}
      testID={`console-subagent-row-${subagent.id}`}
      style={styles.subagentRow}
      highlightStyle={styles.rowHighlight}
    >
      <View style={styles.rowLeft}>
        <View style={styles.providerIconBox}>
          <ProviderIcon size={styles.icon.width} color={styles.icon.color} />
        </View>
        <Text style={styles.subagentTitle} numberOfLines={1}>
          {subagent.title}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <StatusBadge label={badgeLabel} variant={badgeVariant} size="xs" />
      </View>
    </PressHighlight>
  );
}

function ConsoleProviderSubagentRow({ subagent }: { subagent: ConsoleWorkspaceSubagent }) {
  const { t } = useTranslation();
  const ProviderIcon = useProviderIcon(subagent.provider, subagent.serverId);
  const badgeVariant = getBucketBadgeVariant(subagent.bucket);
  const badgeLabel = getStatusBucketLabel(subagent.bucket, t);

  return (
    <View
      accessibilityRole="none"
      testID={`console-provider-subagent-row-${subagent.id}`}
      style={styles.providerSubagentRow}
    >
      <View style={styles.rowLeft}>
        <View style={styles.providerIconBox}>
          <ProviderIcon size={styles.icon.width} color={styles.icon.color} />
        </View>
        <Text style={styles.providerSubagentTitle} numberOfLines={1}>
          {subagent.title}
        </Text>
        <StatusBadge label={t("subagents.providerBadge", "Subagent")} variant="muted" size="xs" />
      </View>
      <View style={styles.rowRight}>
        <StatusBadge label={badgeLabel} variant={badgeVariant} size="xs" />
      </View>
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
  workspaceBlock: {
    flexDirection: "column",
    gap: theme.spacing[1],
  },
  workspaceRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
  },
  workspaceRowSelected: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
    borderColor: theme.colors.accent,
  },
  agentsList: {
    flexDirection: "column",
    gap: theme.spacing[1],
  },
  agentBlock: {
    flexDirection: "column",
    gap: theme.spacing[1],
  },
  agentRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: theme.spacing[2],
    paddingLeft: theme.spacing[6],
    paddingRight: theme.spacing[3],
    backgroundColor: theme.colors.surface1,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
  },
  agentRowActive: {
    backgroundColor: theme.colors.surfaceSidebarSelected,
    borderColor: theme.colors.accent,
  },
  subagentRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: theme.spacing[2],
    paddingLeft: theme.spacing[8],
    paddingRight: theme.spacing[3],
    backgroundColor: theme.colors.surface0,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
  },
  providerSubagentRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: theme.spacing[2],
    paddingLeft: theme.spacing[8],
    paddingRight: theme.spacing[3],
    backgroundColor: theme.colors.surface0,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    gap: theme.spacing[2],
    opacity: 0.85,
  },
  rowHighlight: {
    backgroundColor: theme.colors.surface3,
  },
  rowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
  },
  rowRight: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
  },
  providerIconBox: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  workspaceTitle: {
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
    flex: 1,
  },
  textSelected: {
    color: theme.colors.accent,
    fontWeight: theme.fontWeight.semibold,
  },
  agentTitle: {
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
    flex: 1,
  },
  textActive: {
    color: theme.colors.accent,
    fontWeight: theme.fontWeight.medium,
  },
  subagentTitle: {
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
    flex: 1,
  },
  providerSubagentTitle: {
    fontSize: theme.fontSize.sm,
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foregroundMuted,
    flex: 1,
  },
  icon: {
    width: theme.iconSize.sm,
    color: theme.colors.foregroundMuted,
  },
}));
