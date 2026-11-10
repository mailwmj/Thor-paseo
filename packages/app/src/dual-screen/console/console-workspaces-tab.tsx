import { useCallback, useMemo } from "react";
import { ScrollView, Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { useSettings } from "@/hooks/use-settings";
import { useFocusScroll, type FocusScrollRow } from "@/components/ui/focus-scroll";
import { PressHighlight } from "@/components/ui/press-highlight";
import { StatusBadge, type StatusBadgeVariant } from "@/components/ui/status-badge";
import { ProjectIconView } from "@/components/project-icon-view";
import { SubagentListItem } from "@/subagents/subagent-list-item";
import { getStatusBucketLabel } from "@/hooks/sidebar-status-view-model";
import { projectIconPlaceholderLabelFromDisplayName } from "@/utils/project-display-name";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { latestTopLevelAgentId } from "@/workspace-tabs/latest-agent";
import { openPreferredWorkspaceTarget } from "@/workspace-tabs/open-beside";
import type { AgentAddress } from "@getpaseo/protocol/addresses";
import type { SidebarStateBucket } from "@/utils/sidebar-agent-state";
import { THOR_BOTTOM, thorBottomType } from "../shared/thor-ui";
import { useThorTimeAgo } from "../shared/relative-time";
import { useThorFocusable } from "../focus/thor-focus-scope";
import { ConsoleWorkspaceMenuButton } from "./workspace-menu-button";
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

/**
 * "项目" tab (UX-v2 card S-03): projects, their workspaces, and the agents inside them.
 *
 * The old page repeated a workspace's title on its own row and again on the agent row under it,
 * which cost a line per agent and left two projects on screen. A workspace that holds a single
 * agent now prints one row, with the branch on the second line; only a workspace with several
 * agents spends a row of its own to label them.
 */
export function ConsoleWorkspacesTab() {
  const model = useConsoleWorkspacesModel();
  const { scrollRef, scrollProps, reveal } = useFocusScroll();

  if (model.projects.length === 0) {
    return <View style={styles.emptyContainer} testID="console-tab-content-workspaces" />;
  }

  // UX-v2 card S-12: the rows are the page's stops, and the cursor starts on the first agent row —
  // the thing a workspace row and a project header only label.
  const initialAgentId = firstAgentId(model.projects);

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scrollView}
      contentContainerStyle={styles.scrollContent}
      testID="console-workspaces-scroll"
      {...scrollProps}
    >
      {model.projects.map((project) => (
        <ConsoleProjectSection
          key={project.id}
          project={project}
          focusedTarget={model.focusedTarget}
          initialAgentId={initialAgentId}
          reveal={reveal}
        />
      ))}
    </ScrollView>
  );
}

/** The cursor id of one agent row; the page's first stop is the first one's. */
export function agentRowFocusId(agentId: string): string {
  return `console-agent-row-focus-${agentId}`;
}

/** The cursor id of the workspace row a multi-agent workspace spends; its ⋮ is never a stop. */
export function workspaceRowFocusId(workspaceKey: string): string {
  return `console-workspace-row-focus-${workspaceKey}`;
}

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const ROW_RADIUS = 8;

function firstAgentId(projects: readonly ConsoleProjectItem[]): string | null {
  for (const project of projects) {
    for (const workspace of project.workspaces) {
      const first = workspace.agents[0];
      if (first) return first.agent.id;
    }
  }
  return null;
}

/** What a row needs to keep the cursor's row in view; the page owns the scroll view. */
interface RowList {
  reveal(row: FocusScrollRow): void;
}

function ConsoleProjectSection({
  project,
  focusedTarget,
  initialAgentId,
  reveal,
}: {
  project: ConsoleProjectItem;
  focusedTarget: ConsoleFocusedTarget | null;
  initialAgentId: string | null;
  reveal: RowList["reveal"];
}) {
  return (
    <View style={styles.projectSection} testID={`console-project-section-${project.id}`}>
      <View style={styles.projectHeader} testID={`console-project-header-${project.id}`}>
        <ProjectIconView
          iconDataUri={null}
          initial={projectIconPlaceholderLabelFromDisplayName(project.displayName)
            .charAt(0)
            .toUpperCase()}
          projectViewKey={project.id}
          size={20}
          textStyle={styles.projectInitial}
        />
        <Text style={styles.projectName} numberOfLines={1}>
          {project.displayName}
        </Text>
        <Text style={styles.projectCount} testID={`console-project-count-${project.id}`}>
          {project.agentCount}
        </Text>
      </View>
      {project.workspaces.map((workspace) => (
        <ConsoleWorkspaceBlock
          key={workspace.workspaceKey}
          workspaceItem={workspace}
          focusedTarget={focusedTarget}
          initialAgentId={initialAgentId}
          reveal={reveal}
        />
      ))}
    </View>
  );
}

function ConsoleWorkspaceBlock({
  workspaceItem,
  focusedTarget,
  initialAgentId,
  reveal,
}: {
  workspaceItem: ConsoleWorkspaceItem;
  focusedTarget: ConsoleFocusedTarget | null;
  initialAgentId: string | null;
  reveal: RowList["reveal"];
}) {
  const { workspace, agents } = workspaceItem;
  const branchLabel = workspace.currentBranch ?? workspace.name;
  // One agent is the common case: its own row carries the branch, so the workspace line would only
  // repeat what the agent row already says.
  const showWorkspaceRow = agents.length !== 1;
  // THOR(p2-29): a workspace row on this page used to only switch the upper screen, which left the
  // lower screen unchanged (the report "项目页点行打不开"). It now opens this workspace's conversation
  // like every other pressable row here — for the workspace's most recently active top-level agent,
  // the same rule a preview tab follows when it has no focused agent. A workspace with no agent has
  // no conversation to open, so it keeps navigating the upper screen.
  const handleWorkspacePress = useCallback(() => {
    const agentId = latestTopLevelAgentId(workspaceItem.workspaceKey);
    if (agentId) {
      openBottomConversation({
        serverId: workspaceItem.serverId,
        agentId,
        workspaceId: workspaceItem.workspaceId,
      });
      return;
    }
    navigateToWorkspace({
      serverId: workspaceItem.serverId,
      workspaceId: workspaceItem.workspaceId,
    });
  }, [workspaceItem.serverId, workspaceItem.workspaceId, workspaceItem.workspaceKey]);

  const workspaceFocusId = workspaceRowFocusId(workspaceItem.workspaceKey);
  const workspaceFocusable = useThorFocusable({
    id: workspaceFocusId,
    onActivate: handleWorkspacePress,
    radius: ROW_RADIUS,
    scrollIntoView: reveal,
  });

  return (
    <View
      style={styles.workspaceBlock}
      testID={`console-workspace-block-${workspaceItem.workspaceKey}`}
    >
      {showWorkspaceRow ? (
        <PressHighlight
          ref={workspaceFocusable.ref}
          onLayout={workspaceFocusable.onLayout}
          accessibilityRole="button"
          onPress={handleWorkspacePress}
          testID={`console-workspace-row-${workspaceItem.workspaceKey}`}
          style={styles.workspaceRow}
          highlightStyle={styles.workspaceRowHighlight}
        >
          <Text style={styles.workspaceName} numberOfLines={1}>
            {branchLabel}
          </Text>
        </PressHighlight>
      ) : null}
      {agents.map((agentItem) => (
        <ConsoleAgentBlock
          key={agentItem.agent.id}
          agentItem={agentItem}
          workspace={workspaceItem}
          secondaryLine={showWorkspaceRow ? null : branchLabel}
          focusedTarget={focusedTarget}
          initial={agentItem.agent.id === initialAgentId}
          reveal={reveal}
        />
      ))}
    </View>
  );
}

function ConsoleAgentBlock({
  agentItem,
  workspace,
  secondaryLine,
  focusedTarget,
  initial,
  reveal,
}: {
  agentItem: ConsoleWorkspaceAgent;
  workspace: ConsoleWorkspaceItem;
  /** The branch, printed under the title when no workspace row carries it. */
  secondaryLine: string | null;
  focusedTarget: ConsoleFocusedTarget | null;
  /** UX-v2 card S-12: this is the page's first stop. */
  initial: boolean;
  reveal: RowList["reveal"];
}) {
  const { agent, serverId, bucket, isActive, subagents } = agentItem;
  const { t } = useTranslation();
  const openInSidePane = useSettings((settings) => settings.openInSidePane);
  const timeAgo = useThorTimeAgo(agent.lastActivityAt ?? agent.updatedAt);

  // P2-UX §3c: an agent row opens that agent's conversation on the lower screen; the upper
  // screen keeps whatever it was showing.
  const handleAgentPress = useCallback(() => {
    openBottomConversation({ serverId, agentId: agent.id, workspaceId: workspace.workspaceId });
  }, [serverId, agent.id, workspace.workspaceId]);

  const handleOpenSubagent = useCallback(
    (address: AgentAddress) => {
      navigateToAgent({
        serverId: address.serverId,
        agentId: address.agentId,
        workspaceId: workspace.workspaceId,
      });
    },
    [workspace.workspaceId],
  );

  const handleOpenProviderSubagent = useCallback(
    (parentAgentId: string, subagentId: string) => {
      openPreferredWorkspaceTarget({
        workspaceKey: workspace.workspaceKey,
        target: { kind: "provider_subagent", parentAgentId, subagentId },
        source: "subagents",
        preferences: openInSidePane,
      });
    },
    [openInSidePane, workspace.workspaceKey],
  );

  const title = agent.title?.trim() || t("agentList.fallbackTitle");
  // UX-v2 card R1-13: an agent row always spends two lines. A multi-agent workspace labels itself
  // on the 28dp group header, so its rows carry only the time.
  const meta = [secondaryLine, timeAgo].filter(Boolean).join(" · ");
  const accessibilityState = useMemo(() => ({ selected: isActive }), [isActive]);
  const focusId = agentRowFocusId(agent.id);
  // UX-v2 card S-12: the row is the stop, not its ⋮ — a menu is a touch gesture, and the card keeps
  // it out of the cursor's path.
  const focusable = useThorFocusable({
    id: focusId,
    onActivate: handleAgentPress,
    radius: ROW_RADIUS,
    initial,
    scrollIntoView: reveal,
  });

  return (
    <View style={styles.agentBlock} testID={`console-agent-block-${agent.id}`}>
      <PressHighlight
        ref={focusable.ref}
        onLayout={focusable.onLayout}
        accessibilityRole="button"
        accessibilityState={accessibilityState}
        aria-selected={isActive}
        onPress={handleAgentPress}
        testID={`console-agent-row-${agent.id}`}
        style={styles.agentRow}
        highlightStyle={styles.agentRowHighlight}
      >
        <AgentStatusDot bucket={bucket} />
        <View style={styles.agentColumn}>
          <Text style={[styles.agentTitle, isActive && styles.agentTitleActive]} numberOfLines={1}>
            {title}
          </Text>
          {meta ? (
            <Text style={styles.agentMeta} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>
        <StatusBadge
          label={getStatusBucketLabel(bucket, t)}
          variant={getBucketBadgeVariant(bucket)}
          size="xs"
        />
        <ConsoleWorkspaceMenuButton
          workspace={workspace.workspace}
          selected={workspace.isSelected}
          testID={`console-agent-menu-${agent.id}`}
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
            workspaceId: workspace.workspaceId,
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

function AgentStatusDot({ bucket }: { bucket: SidebarStateBucket }) {
  const dotStyle = statusDotStyle(bucket);
  return (
    <View style={styles.dotSlot}>
      <View style={[styles.dot, dotStyle]} testID={`console-agent-dot-${bucket}`} />
    </View>
  );
}

/** The dot band's colours, the same ones the sidebar's rows use for the same buckets. */
function statusDotStyle(bucket: SidebarStateBucket) {
  switch (bucket) {
    case "needs_input":
      return styles.dotNeedsInput;
    case "failed":
      return styles.dotFailed;
    case "running":
      return styles.dotRunning;
    case "attention":
      return styles.dotAttention;
    case "done":
      return styles.dotDone;
  }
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
    // UX-v2 card R1-13: 4dp between project groups; the head row does the grouping.
    gap: theme.spacing[1],
  },
  emptyContainer: {
    flex: 1,
  },
  projectSection: {
    flexDirection: "column",
  },
  projectHeader: {
    // UX-v2 card R1-13: 28dp, matching the 20dp identity block it leads with.
    height: 28,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing[2],
    gap: theme.spacing[1.5],
  },
  projectInitial: {
    fontSize: 10,
  },
  projectName: {
    fontSize: theme.fontSize[thorBottomType.label],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foregroundMuted,
  },
  projectCount: {
    fontSize: theme.fontSize[thorBottomType.label],
    color: theme.colors.foregroundMuted,
  },
  workspaceBlock: {
    flexDirection: "column",
  },
  workspaceRow: {
    // UX-v2 card R1-13: a multi-agent workspace labels its rows with a 28dp group header, not a
    // 55dp row of its own.
    height: 28,
    marginLeft: theme.spacing[4],
    justifyContent: "center",
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.lg,
  },
  workspaceRowHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  workspaceName: {
    fontSize: theme.fontSize[thorBottomType.secondary],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foregroundMuted,
  },
  agentBlock: {
    flexDirection: "column",
  },
  agentRow: {
    minHeight: THOR_BOTTOM.rowHeightTwoLine,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: theme.spacing[2],
    paddingRight: theme.spacing[0.5],
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing[2],
  },
  agentRowHighlight: {
    backgroundColor: theme.colors.interactionHighlight,
  },
  agentColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
    gap: theme.spacing[0.5],
  },
  agentTitle: {
    fontSize: theme.fontSize[thorBottomType.primary],
    fontWeight: theme.fontWeight.normal,
    color: theme.colors.foreground,
  },
  agentTitleActive: {
    color: theme.colors.accent,
  },
  agentMeta: {
    fontSize: theme.fontSize[thorBottomType.secondary],
    color: theme.colors.foregroundMuted,
  },
  dotSlot: {
    width: 16,
    height: 16,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: theme.borderRadius.full,
  },
  dotNeedsInput: {
    backgroundColor: theme.colors.statusDotWarning,
  },
  dotFailed: {
    backgroundColor: theme.colors.statusDotDanger,
  },
  dotRunning: {
    backgroundColor: theme.colors.statusDotRunning,
  },
  dotAttention: {
    backgroundColor: theme.colors.statusDotSuccess,
  },
  dotDone: {
    backgroundColor: theme.colors.border,
  },
  subagentIndent: {
    marginLeft: theme.spacing[4],
  },
}));
