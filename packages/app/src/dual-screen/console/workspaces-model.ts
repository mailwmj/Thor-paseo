import { useMemo } from "react";
import { useShallow } from "zustand/shallow";
import { getParentAddressFromLabels } from "@getpaseo/protocol/agent-labels";
import type { ProviderSubagentDescriptorPayload } from "@getpaseo/protocol/messages";
import { useSessionStore, type Agent, type WorkspaceDescriptor } from "@/stores/session-store";
import {
  useWorkspaceLayoutStore,
  collectAllTabs,
  findPaneById,
} from "@/stores/workspace-layout-store";
import { useProviderSubagentStore } from "@/subagents/provider-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import {
  STATUS_BUCKET_ORDER,
  deriveSidebarStateBucket,
  type SidebarStateBucket,
} from "@/utils/sidebar-agent-state";
import { projectNameForWorkspace } from "@/hooks/sidebar-workspaces-view-model";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { useVisibleWorkspace } from "../shared/visible-workspace";

export interface ConsoleWorkspaceSubagent {
  id: string;
  serverId: string;
  parentAgentId: string;
  title: string;
  description: string | null;
  status: string;
  bucket: SidebarStateBucket;
  isProviderSubagent: boolean;
  provider: string;
  createdAt: Date;
}

export interface ConsoleWorkspaceAgent {
  agent: Agent;
  serverId: string;
  workspaceId: string;
  bucket: SidebarStateBucket;
  isActive: boolean;
  subagents: ConsoleWorkspaceSubagent[];
  providerSubagents: ConsoleWorkspaceSubagent[];
  totalSubagentCount: number;
}

export interface ConsoleWorkspaceItem {
  workspace: WorkspaceDescriptor;
  serverId: string;
  workspaceKey: string;
  bucket: SidebarStateBucket;
  isSelected: boolean;
  agents: ConsoleWorkspaceAgent[];
}

export interface ConsoleProjectItem {
  id: string;
  displayName: string;
  bucket: SidebarStateBucket;
  workspaces: ConsoleWorkspaceItem[];
}

export interface ConsoleWorkspacesModel {
  projects: ConsoleProjectItem[];
  totalProjects: number;
  totalWorkspaces: number;
  totalAgents: number;
}

export interface ConsoleWorkspacesInput {
  agents: Record<string, Map<string, Agent> | undefined>;
  workspaces: Record<string, Map<string, WorkspaceDescriptor> | undefined>;
  visibleSelection: ActiveWorkspaceSelection | null;
  activeAgentId: string | null;
  providerSubagents?: Map<string, ProviderSubagentDescriptorPayload>;
}

function getBucketRank(bucket: SidebarStateBucket): number {
  const index = STATUS_BUCKET_ORDER.indexOf(bucket);
  return index >= 0 ? index : STATUS_BUCKET_ORDER.length;
}

function compareByBucketThenTime<
  T extends { bucket: SidebarStateBucket; timestamp: number; title: string },
>(a: T, b: T): number {
  const rankDiff = getBucketRank(a.bucket) - getBucketRank(b.bucket);
  if (rankDiff !== 0) return rankDiff;
  if (a.timestamp !== b.timestamp) return b.timestamp - a.timestamp;
  return a.title.localeCompare(b.title);
}

function deriveProviderSubagentBucket(status: string): SidebarStateBucket {
  if (status === "failed") return "failed";
  if (status === "running") return "running";
  return "done";
}

function collectProviderSubagents(
  providerSubagents: Map<string, ProviderSubagentDescriptorPayload> | undefined,
  serverId: string,
  agentId: string,
): ConsoleWorkspaceSubagent[] {
  if (!providerSubagents) return [];
  const provSubagents: ConsoleWorkspaceSubagent[] = [];
  const prefix = `${serverId}\0${agentId}\0`;
  for (const [key, desc] of providerSubagents.entries()) {
    if (!key.startsWith(prefix)) continue;
    provSubagents.push({
      id: desc.id,
      serverId,
      parentAgentId: agentId,
      title: desc.title || desc.id,
      description: desc.description ?? null,
      status: desc.status,
      bucket: deriveProviderSubagentBucket(desc.status),
      isProviderSubagent: true,
      provider: desc.provider,
      createdAt: new Date(),
    });
  }
  return provSubagents;
}

function deriveWorkspaceBucket(
  defaultStatus: SidebarStateBucket,
  agents: readonly ConsoleWorkspaceAgent[],
): SidebarStateBucket {
  if (agents.length === 0) return defaultStatus;
  let minRank = getBucketRank(defaultStatus);
  let result = defaultStatus;
  for (const ag of agents) {
    const rank = getBucketRank(ag.bucket);
    if (rank < minRank) {
      minRank = rank;
      result = ag.bucket;
    }
  }
  return result;
}

function deriveProjectBucket(workspaces: readonly ConsoleWorkspaceItem[]): SidebarStateBucket {
  let projectBucket: SidebarStateBucket = "done";
  let minRank = getBucketRank(projectBucket);
  for (const ws of workspaces) {
    const rank = getBucketRank(ws.bucket);
    if (rank < minRank) {
      minRank = rank;
      projectBucket = ws.bucket;
    }
  }
  return projectBucket;
}

function buildWorkspaceAgents({
  rawAgents,
  childAgentsByParent,
  providerSubagents,
  serverId,
  workspaceId,
  isWorkspaceSelected,
  activeAgentId,
}: {
  rawAgents: Agent[];
  childAgentsByParent: Map<string, Agent[]>;
  providerSubagents: Map<string, ProviderSubagentDescriptorPayload> | undefined;
  serverId: string;
  workspaceId: string;
  isWorkspaceSelected: boolean;
  activeAgentId: string | null;
}): ConsoleWorkspaceAgent[] {
  const result: ConsoleWorkspaceAgent[] = [];
  for (const agent of rawAgents) {
    const bucket = deriveSidebarStateBucket({
      status: agent.status,
      pendingPermissionCount: agent.pendingPermissions?.length ?? 0,
      requiresAttention: agent.requiresAttention,
      attentionReason: agent.attentionReason,
      backgroundWork: agent.backgroundWork,
    });

    const isAgentActive = isWorkspaceSelected && activeAgentId === agent.id;
    const rawChildren = childAgentsByParent.get(agent.id) ?? [];
    const subagents: ConsoleWorkspaceSubagent[] = rawChildren.map((child) => ({
      id: child.id,
      serverId: child.serverId,
      parentAgentId: agent.id,
      title: child.title ?? child.id,
      description: null,
      status: child.status,
      bucket: deriveSidebarStateBucket({
        status: child.status,
        pendingPermissionCount: child.pendingPermissions?.length ?? 0,
        requiresAttention: child.requiresAttention,
        attentionReason: child.attentionReason,
        backgroundWork: child.backgroundWork,
      }),
      isProviderSubagent: false,
      provider: child.provider,
      createdAt: child.createdAt,
    }));

    const provSubagents = collectProviderSubagents(providerSubagents, serverId, agent.id);

    result.push({
      agent,
      serverId,
      workspaceId,
      bucket,
      isActive: isAgentActive,
      subagents,
      providerSubagents: provSubagents,
      totalSubagentCount: subagents.length + provSubagents.length,
    });
  }

  result.sort((a, b) => {
    const timeA =
      (
        a.agent.attentionTimestamp ??
        a.agent.lastActivityAt ??
        a.agent.updatedAt ??
        a.agent.createdAt
      )?.getTime() ?? 0;
    const timeB =
      (
        b.agent.attentionTimestamp ??
        b.agent.lastActivityAt ??
        b.agent.updatedAt ??
        b.agent.createdAt
      )?.getTime() ?? 0;
    return compareByBucketThenTime(
      { bucket: a.bucket, timestamp: timeA, title: a.agent.title ?? "" },
      { bucket: b.bucket, timestamp: timeB, title: b.agent.title ?? "" },
    );
  });

  return result;
}

function buildFinalProjectsList(
  projectsMap: Map<string, { id: string; displayName: string; workspaces: ConsoleWorkspaceItem[] }>,
): ConsoleProjectItem[] {
  const projects: ConsoleProjectItem[] = [];

  for (const proj of projectsMap.values()) {
    proj.workspaces.sort((a, b) => {
      const timeA = (a.workspace.lastUserMessageAt ?? a.workspace.createdAt)?.getTime() ?? 0;
      const timeB = (b.workspace.lastUserMessageAt ?? b.workspace.createdAt)?.getTime() ?? 0;
      return compareByBucketThenTime(
        { bucket: a.bucket, timestamp: timeA, title: a.workspace.name },
        { bucket: b.bucket, timestamp: timeB, title: b.workspace.name },
      );
    });

    projects.push({
      id: proj.id,
      displayName: proj.displayName,
      bucket: deriveProjectBucket(proj.workspaces),
      workspaces: proj.workspaces,
    });
  }

  projects.sort((a, b) => {
    return compareByBucketThenTime(
      { bucket: a.bucket, timestamp: 0, title: a.displayName },
      { bucket: b.bucket, timestamp: 0, title: b.displayName },
    );
  });

  return projects;
}

function indexAgents(validAgents: readonly Agent[], serverId: string) {
  const childAgentsByParent = new Map<string, Agent[]>();
  const topLevelAgentsByWorkspace = new Map<string, Agent[]>();

  for (const agent of validAgents) {
    const parentAddress = getParentAddressFromLabels(agent.labels, serverId);
    if (parentAddress && parentAddress.serverId === serverId) {
      const list = childAgentsByParent.get(parentAddress.agentId) ?? [];
      list.push(agent);
      childAgentsByParent.set(parentAddress.agentId, list);
    } else if (agent.workspaceId) {
      const list = topLevelAgentsByWorkspace.get(agent.workspaceId) ?? [];
      list.push(agent);
      topLevelAgentsByWorkspace.set(agent.workspaceId, list);
    }
  }

  return { childAgentsByParent, topLevelAgentsByWorkspace };
}

export function selectConsoleWorkspacesModel(
  input: ConsoleWorkspacesInput,
): ConsoleWorkspacesModel {
  const {
    agents: serverAgents,
    workspaces: serverWorkspaces,
    visibleSelection,
    activeAgentId,
    providerSubagents,
  } = input;

  const projectsMap = new Map<
    string,
    {
      id: string;
      displayName: string;
      workspaces: ConsoleWorkspaceItem[];
    }
  >();

  const serverIds = new Set([...Object.keys(serverAgents), ...Object.keys(serverWorkspaces)]);

  let totalWorkspacesCount = 0;
  let totalAgentsCount = 0;

  for (const serverId of serverIds) {
    const agentMap = serverAgents[serverId];
    const workspaceMap = serverWorkspaces[serverId];

    if (!workspaceMap) continue;

    // Index agents by workspace
    const validAgents = agentMap
      ? Array.from(agentMap.values()).filter((a) => !a.archivedAt && !a.background)
      : [];

    const { childAgentsByParent, topLevelAgentsByWorkspace } = indexAgents(validAgents, serverId);

    for (const workspace of workspaceMap.values()) {
      if (workspace.archivingAt) continue;

      totalWorkspacesCount++;
      const isWorkspaceSelected =
        visibleSelection?.serverId === serverId && visibleSelection?.workspaceId === workspace.id;

      const workspaceKey =
        buildWorkspaceTabPersistenceKey({ serverId, workspaceId: workspace.id }) ??
        `${serverId}:${workspace.id}`;

      const rawWorkspaceAgents = topLevelAgentsByWorkspace.get(workspace.id) ?? [];
      const workspaceAgents = buildWorkspaceAgents({
        rawAgents: rawWorkspaceAgents,
        childAgentsByParent,
        providerSubagents,
        serverId,
        workspaceId: workspace.id,
        isWorkspaceSelected,
        activeAgentId,
      });

      totalAgentsCount += workspaceAgents.length;

      const workspaceBucket = deriveWorkspaceBucket(workspace.status ?? "done", workspaceAgents);

      const workspaceItem: ConsoleWorkspaceItem = {
        workspace,
        serverId,
        workspaceKey,
        bucket: workspaceBucket,
        isSelected: isWorkspaceSelected,
        agents: workspaceAgents,
      };

      // Group into project
      const projectId = workspace.projectId || workspace.projectDisplayName || workspace.name;
      const projectDisplayName =
        workspace.projectDisplayName || projectNameForWorkspace(workspace) || projectId;

      const existingProject = projectsMap.get(projectId);
      if (existingProject) {
        existingProject.workspaces.push(workspaceItem);
      } else {
        projectsMap.set(projectId, {
          id: projectId,
          displayName: projectDisplayName,
          workspaces: [workspaceItem],
        });
      }
    }
  }

  const projects = buildFinalProjectsList(projectsMap);

  return {
    projects,
    totalProjects: projects.length,
    totalWorkspaces: totalWorkspacesCount,
    totalAgents: totalAgentsCount,
  };
}

export function useConsoleWorkspacesModel(): ConsoleWorkspacesModel {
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

  const activeAgentId = useWorkspaceLayoutStore((state) => {
    if (!visibleSelection) return null;
    const workspaceKey = buildWorkspaceTabPersistenceKey(visibleSelection);
    if (!workspaceKey) return null;
    const layout = state.layoutByWorkspace[workspaceKey];
    if (!layout) return null;
    const focusedTabId = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
    if (!focusedTabId) return null;
    const tabs = collectAllTabs(layout.root);
    const focusedTab = tabs.find((t) => t.tabId === focusedTabId);
    return focusedTab?.target.kind === "agent" ? focusedTab.target.agentId : null;
  });

  const providerSubagents = useProviderSubagentStore((state) => state.descriptors);

  return useMemo(
    () =>
      selectConsoleWorkspacesModel({
        agents: serverAgents,
        workspaces: serverWorkspaces,
        visibleSelection,
        activeAgentId,
        providerSubagents,
      }),
    [serverAgents, serverWorkspaces, visibleSelection, activeAgentId, providerSubagents],
  );
}
