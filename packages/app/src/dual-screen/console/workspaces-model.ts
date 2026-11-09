import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useShallow } from "zustand/shallow";
import { getParentAddressFromLabels } from "@getpaseo/protocol/agent-labels";
import { useSessionStore, type Agent, type WorkspaceDescriptor } from "@/stores/session-store";
import {
  useWorkspaceLayoutStore,
  collectAllTabs,
  findPaneById,
} from "@/stores/workspace-layout-store";
import { useProviderSubagentStore } from "@/subagents/provider-store";
import {
  mergeSubagentRows,
  selectSubagentsForParent,
  selectProviderSubagentsForParent,
  type ProviderSubagentSelectState,
  type SubagentRow,
} from "@/subagents/select";
import { buildWorkspaceTabPersistenceKey, type WorkspaceTabTarget } from "@/workspace-tabs/model";
import {
  STATUS_BUCKET_ORDER,
  aggregateSidebarStateBuckets,
  deriveSidebarStateBucket,
  type SidebarStateBucket,
} from "@/utils/sidebar-agent-state";
import {
  createSidebarWorkspaceEntry,
  type SidebarWorkspaceEntry,
} from "@/hooks/sidebar-workspaces-view-model";
import { buildStatusGroups } from "@/hooks/sidebar-status-view-model";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { useVisibleWorkspace } from "../shared/visible-workspace";

export interface ConsoleWorkspaceAgent {
  agent: Agent;
  serverId: string;
  workspaceId: string;
  bucket: SidebarStateBucket;
  isActive: boolean;
  subagents: SubagentRow[];
}

export interface ConsoleWorkspaceItem {
  workspace: SidebarWorkspaceEntry;
  serverId: string;
  workspaceId: string;
  workspaceKey: string;
  bucket: SidebarStateBucket;
  isSelected: boolean;
  agents: ConsoleWorkspaceAgent[];
}

export interface ConsoleProjectItem {
  id: string;
  displayName: string;
  bucket: SidebarStateBucket;
  /** Agents under every workspace of the project, for the group header's count. */
  agentCount: number;
  workspaces: ConsoleWorkspaceItem[];
}

/**
 * What the upper screen currently has focused, named by full identity rather than by id alone.
 * Provider subagent ids are only unique within their parent (the store indexes them by
 * server/parent/id), so an id comparison highlights every same-named child in the tree.
 */
export type ConsoleFocusedTarget =
  | { kind: "agent"; serverId: string; workspaceId: string; agentId: string }
  | {
      kind: "provider_subagent";
      serverId: string;
      workspaceId: string;
      parentAgentId: string;
      subagentId: string;
    };

export interface ConsoleWorkspacesModel {
  projects: ConsoleProjectItem[];
  totalProjects: number;
  totalWorkspaces: number;
  totalAgents: number;
  focusedTarget: ConsoleFocusedTarget | null;
}

export interface ConsoleWorkspacesInput {
  agents?: Record<string, Map<string, Agent> | undefined>;
  workspaces?: Record<string, Map<string, WorkspaceDescriptor> | undefined>;
  visibleSelection: ActiveWorkspaceSelection | null;
  focusedTarget: ConsoleFocusedTarget | null;
  providerSubagents?: ProviderSubagentSelectState;
  /** The status groups reuse the sidebar's labels, so the caller owns the translation function. */
  t: TFunction;
}

const EMPTY_PENDING_ARCHIVE_KEYS: ReadonlySet<string> = new Set();

function bucketRank(bucket: SidebarStateBucket): number {
  const index = STATUS_BUCKET_ORDER.indexOf(bucket);
  return index >= 0 ? index : STATUS_BUCKET_ORDER.length;
}

function compareAgentsByStatus(a: ConsoleWorkspaceAgent, b: ConsoleWorkspaceAgent): number {
  const rankDiff = bucketRank(a.bucket) - bucketRank(b.bucket);
  if (rankDiff !== 0) return rankDiff;
  const timeA = a.agent.lastActivityAt?.getTime() ?? a.agent.createdAt.getTime();
  const timeB = b.agent.lastActivityAt?.getTime() ?? b.agent.createdAt.getTime();
  return timeB - timeA;
}

/**
 * Names the upper screen's focused tab by full identity. The focused tab target alone says
 * `agentId` or `subagentId`; the workspace comes from the selection the tab lives under.
 */
export function deriveConsoleFocusedTarget(input: {
  selection: ActiveWorkspaceSelection | null;
  target: WorkspaceTabTarget | null;
}): ConsoleFocusedTarget | null {
  const { selection, target } = input;
  if (!selection || !target) return null;
  if (target.kind === "agent") {
    return {
      kind: "agent",
      serverId: selection.serverId,
      workspaceId: selection.workspaceId,
      agentId: target.agentId,
    };
  }
  if (target.kind === "provider_subagent") {
    return {
      kind: "provider_subagent",
      serverId: selection.serverId,
      workspaceId: selection.workspaceId,
      parentAgentId: target.parentAgentId,
      subagentId: target.subagentId,
    };
  }
  return null;
}

/**
 * Whether the upper screen has this child row focused. A managed child is a plain agent tab, so
 * its address (server + agent id) is the identity; a provider child is only reachable through
 * its parent's tab target, so the parent and workspace are part of the match.
 */
export function isSubagentRowFocused(input: {
  row: SubagentRow;
  serverId: string;
  workspaceId: string;
  focusedTarget: ConsoleFocusedTarget | null;
}): boolean {
  const { row, serverId, workspaceId, focusedTarget } = input;
  if (!focusedTarget) return false;
  if (row.kind === "paseo") {
    return (
      focusedTarget.kind === "agent" &&
      focusedTarget.serverId === row.address.serverId &&
      focusedTarget.agentId === row.address.agentId
    );
  }
  return (
    focusedTarget.kind === "provider_subagent" &&
    focusedTarget.serverId === serverId &&
    focusedTarget.workspaceId === workspaceId &&
    focusedTarget.parentAgentId === row.parentAgentId &&
    focusedTarget.subagentId === row.id
  );
}

/**
 * Composes one workspace's agent level: top-level agents, each with the rows the shared
 * subagent selectors return. Status and ordering come from the sidebar's derivations
 * (`deriveSidebarStateBucket`, `STATUS_BUCKET_ORDER`); nothing here re-derives them.
 */
function deriveWorkspaceAgents({
  agentsMap,
  sessions,
  serverId,
  workspaceId,
  focusedTarget,
  providerSubagents,
}: {
  agentsMap: Map<string, Agent> | undefined;
  sessions: Record<string, { agents: Map<string, Agent> }>;
  serverId: string;
  workspaceId: string;
  focusedTarget: ConsoleFocusedTarget | null;
  providerSubagents?: ProviderSubagentSelectState;
}): ConsoleWorkspaceAgent[] {
  if (!agentsMap) return [];
  const result: ConsoleWorkspaceAgent[] = [];

  for (const agent of agentsMap.values()) {
    if (agent.workspaceId !== workspaceId || agent.archivedAt || agent.background) {
      continue;
    }
    if (getParentAddressFromLabels(agent.labels, serverId)) {
      // Subagents belong to their parent's row, not to the workspace's top level.
      continue;
    }

    const bucket = deriveSidebarStateBucket({
      status: agent.status,
      pendingPermissionCount: agent.pendingPermissions?.length ?? 0,
      requiresAttention: agent.requiresAttention,
      attentionReason: agent.attentionReason,
      backgroundWork: agent.backgroundWork,
    });

    const params = { serverId, parentAgentId: agent.id };
    const paseoRows = selectSubagentsForParent({ sessions }, params, EMPTY_PENDING_ARCHIVE_KEYS);
    const providerRows = providerSubagents
      ? selectProviderSubagentsForParent(providerSubagents, params, true)
      : [];
    result.push({
      agent,
      serverId,
      workspaceId,
      bucket,
      isActive:
        focusedTarget?.kind === "agent" &&
        focusedTarget.serverId === serverId &&
        focusedTarget.workspaceId === workspaceId &&
        focusedTarget.agentId === agent.id,
      subagents: mergeSubagentRows(paseoRows, providerRows),
    });
  }

  result.sort(compareAgentsByStatus);
  return result;
}

interface ProjectEntries {
  projectViewKey: string;
  projectName: string;
  entries: SidebarWorkspaceEntry[];
}

/**
 * The project level of the tree. Projects come from the workspace entries themselves — this is
 * the one composition the sidebar model does not hand over, because the bottom screen builds its
 * tree from the session maps it already subscribes to.
 */
function collectEntriesByProject(
  serverWorkspaces: Record<string, Map<string, WorkspaceDescriptor> | undefined>,
): { projects: Map<string, ProjectEntries>; totalWorkspaces: number } {
  const projects = new Map<string, ProjectEntries>();
  let totalWorkspaces = 0;

  for (const [serverId, workspaces] of Object.entries(serverWorkspaces)) {
    if (!workspaces) continue;
    for (const workspace of workspaces.values()) {
      if (workspace.archivingAt !== null && workspace.archivingAt !== undefined) {
        continue;
      }
      totalWorkspaces += 1;

      const entry = createSidebarWorkspaceEntry({ serverId, workspace });
      let project = projects.get(entry.projectViewKey);
      if (!project) {
        project = {
          projectViewKey: entry.projectViewKey,
          projectName: entry.projectName,
          entries: [],
        };
        projects.set(entry.projectViewKey, project);
      }
      project.entries.push(entry);
    }
  }

  return { projects, totalWorkspaces };
}

export function selectConsoleWorkspacesModel(
  input: ConsoleWorkspacesInput,
): ConsoleWorkspacesModel {
  const { visibleSelection, focusedTarget, providerSubagents, t } = input;
  const serverAgents = input.agents ?? {};
  const serverWorkspaces = input.workspaces ?? {};

  const sessions: Record<string, { agents: Map<string, Agent> }> = {};
  for (const [serverId, agents] of Object.entries(serverAgents)) {
    if (agents) sessions[serverId] = { agents };
  }

  const { projects: entriesByProject, totalWorkspaces } = collectEntriesByProject(serverWorkspaces);
  const projectNamesByViewKey = new Map(
    [...entriesByProject].map(([key, project]) => [key, project.projectName]),
  );

  const projects: ConsoleProjectItem[] = [];
  let totalAgents = 0;

  for (const [projectKey, project] of entriesByProject) {
    const workspaces: ConsoleWorkspaceItem[] = [];
    let projectAgentCount = 0;

    for (const group of buildStatusGroups(project.entries, projectNamesByViewKey, t)) {
      for (const entry of group.rows) {
        const isSelected =
          visibleSelection?.serverId === entry.serverId &&
          visibleSelection?.workspaceId === entry.workspaceId;

        const agents = deriveWorkspaceAgents({
          agentsMap: serverAgents[entry.serverId],
          sessions,
          serverId: entry.serverId,
          workspaceId: entry.workspaceId,
          focusedTarget,
          providerSubagents,
        });
        totalAgents += agents.length;
        projectAgentCount += agents.length;

        workspaces.push({
          workspace: entry,
          serverId: entry.serverId,
          workspaceId: entry.workspaceId,
          workspaceKey: entry.workspaceKey,
          bucket: entry.statusBucket,
          isSelected,
          agents,
        });
      }
    }

    projects.push({
      id: projectKey,
      displayName: project.projectName,
      bucket: aggregateSidebarStateBuckets(workspaces.map((workspace) => workspace.bucket)),
      agentCount: projectAgentCount,
      workspaces,
    });
  }

  projects.sort((a, b) => {
    const rankDiff = bucketRank(a.bucket) - bucketRank(b.bucket);
    return rankDiff !== 0 ? rankDiff : a.displayName.localeCompare(b.displayName);
  });

  return {
    projects,
    totalProjects: projects.length,
    totalWorkspaces,
    totalAgents,
    focusedTarget,
  };
}

export function useConsoleWorkspacesModel(): ConsoleWorkspacesModel {
  const { t } = useTranslation();
  const visible = useVisibleWorkspace();
  const visibleSelection = visible.ready ? visible.selection : null;

  const serverAgents = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, Agent> | undefined> = {};
      for (const [serverId, session] of Object.entries(state.sessions)) {
        result[serverId] = session.agents;
      }
      return result;
    }),
  );

  const serverWorkspaces = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, WorkspaceDescriptor> | undefined> = {};
      for (const [serverId, session] of Object.entries(state.sessions)) {
        result[serverId] = session.workspaces;
      }
      return result;
    }),
  );

  const focusedTabTarget = useWorkspaceLayoutStore((state) => {
    if (!visibleSelection) return null;
    const workspaceKey = buildWorkspaceTabPersistenceKey(visibleSelection);
    if (!workspaceKey) return null;
    const layout = state.layoutByWorkspace[workspaceKey];
    if (!layout) return null;
    const focusedTabId = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
    if (!focusedTabId) return null;
    return collectAllTabs(layout.root).find((tab) => tab.tabId === focusedTabId)?.target ?? null;
  });
  const focusedTarget = useMemo(
    () => deriveConsoleFocusedTarget({ selection: visibleSelection, target: focusedTabTarget }),
    [visibleSelection, focusedTabTarget],
  );

  const providerSubagents = useProviderSubagentStore(
    useShallow((state) => ({
      descriptors: state.descriptors,
      hiddenFromTrack: state.hiddenFromTrack,
    })),
  );

  return useMemo(
    () =>
      selectConsoleWorkspacesModel({
        agents: serverAgents,
        workspaces: serverWorkspaces,
        visibleSelection,
        focusedTarget,
        providerSubagents,
        t,
      }),
    [serverAgents, serverWorkspaces, visibleSelection, focusedTarget, providerSubagents, t],
  );
}
