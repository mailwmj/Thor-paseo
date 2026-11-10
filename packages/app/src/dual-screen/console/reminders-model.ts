import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import type { PendingPermission } from "@/types/shared";
import { useShallow } from "zustand/shallow";
import { useSessionStore, type Agent, type WorkspaceDescriptor } from "@/stores/session-store";
import {
  STATUS_BUCKET_ORDER,
  deriveSidebarStateBucket,
  type SidebarStateBucket,
} from "@/utils/sidebar-agent-state";
import {
  createSidebarWorkspaceEntry,
  projectNameForWorkspace,
  type SidebarWorkspaceEntry,
} from "@/hooks/sidebar-workspaces-view-model";
import { consoleNeedsInputKind, type ConsoleNeedsInputKind } from "./agent-status-word";

export type ConsoleReminderBucket = "needs_input" | "failed" | "attention";

export interface ConsoleReminder {
  id: string;
  serverId: string;
  agentId: string;
  workspaceId?: string;
  /**
   * THOR(ux-11 C): the agent's workspace in the shape the sidebar's own row takes, so this row can
   * open the sidebar's workspace menu instead of a second menu written for the lower screen. Absent
   * when the agent is in no workspace this host knows, which is also when there is nothing to open.
   */
  workspaceEntry?: SidebarWorkspaceEntry | null;
  bucket: ConsoleReminderBucket;
  projectName: string;
  agentName: string;
  /**
   * Which card the row opens: a question or a tool approval (UX-v2 card S-01). Only ever set for
   * `needs_input`; the other buckets have nothing to answer.
   */
  needsInputKind: ConsoleNeedsInputKind | null;
  /**
   * When the current status began, which is what the row's relative time means. Falls back through
   * the agent's own timestamps for snapshots that do not carry an attention stamp.
   */
  timestamp: Date | null;
}

export interface ConsoleRemindersResult {
  reminders: ConsoleReminder[];
  displayReminders: ConsoleReminder[];
  totalCount: number;
  remainingCount: number;
}

export interface ConsoleRemindersBySliceInput {
  agents: Record<string, Map<string, Agent> | undefined>;
  workspaces: Record<string, Map<string, WorkspaceDescriptor> | undefined>;
  pendingPermissions?: Record<string, Map<string, PendingPermission> | undefined>;
}

export interface ConsoleRemindersServerEntry {
  agents?: Map<string, Agent>;
  workspaces?: Map<string, WorkspaceDescriptor>;
  pendingPermissions?: Map<string, PendingPermission>;
}

export type ConsoleRemindersInput =
  | ConsoleRemindersBySliceInput
  | Record<string, ConsoleRemindersServerEntry | undefined>;

/**
 * Tone of the tab bar's "input" count badge (UX-v2 card T-02).
 *
 * Amber means something is waiting on the user — a question to answer or an approval to give — or
 * that an agent failed. A finished agent asking to be looked at is a notification, so a page of
 * nothing but those keeps the neutral badge.
 */
export function consoleAlertTone(reminders: readonly ConsoleReminder[]): "warning" | "muted" {
  const urgent = reminders.some(
    (reminder) => reminder.bucket === "needs_input" || reminder.bucket === "failed",
  );
  return urgent ? "warning" : "muted";
}

function isReminderBucket(bucket: SidebarStateBucket): bucket is ConsoleReminderBucket {
  return bucket === "needs_input" || bucket === "failed" || bucket === "attention";
}

function createConsoleReminder(
  serverId: string,
  workspaces: Map<string, WorkspaceDescriptor> | undefined,
  agent: Agent,
  t: TFunction,
  pendingPermissions?: Map<string, PendingPermission>,
): ConsoleReminder | null {
  if (agent.archivedAt || agent.background) return null;

  const requests = pendingPermissions
    ? [...pendingPermissions.values()]
        .filter((entry) => entry.agentId === agent.id)
        .map((entry) => entry.request)
    : agent.pendingPermissions;
  const stalePermissionAttention =
    pendingPermissions && requests.length === 0 && agent.attentionReason === "permission";
  const bucket = deriveSidebarStateBucket({
    status: agent.status,
    pendingPermissionCount: requests.length,
    requiresAttention: stalePermissionAttention ? false : agent.requiresAttention,
    attentionReason: stalePermissionAttention ? null : agent.attentionReason,
    backgroundWork: agent.backgroundWork,
  });

  if (!isReminderBucket(bucket)) return null;

  const workspace = agent.workspaceId ? workspaces?.get(agent.workspaceId) : undefined;
  const projectName = workspace ? projectNameForWorkspace(workspace) : "";
  const agentName = agent.title?.trim() || t("agentList.fallbackTitle");
  const needsInputKind = bucket === "needs_input" ? consoleNeedsInputKind(requests) : null;
  const timestamp = agent.attentionTimestamp ?? agent.lastActivityAt ?? agent.updatedAt ?? null;

  return {
    id: `${serverId}:${agent.id}`,
    serverId,
    agentId: agent.id,
    workspaceId: agent.workspaceId,
    workspaceEntry: workspace ? createSidebarWorkspaceEntry({ serverId, workspace }) : null,
    bucket,
    projectName,
    agentName,
    needsInputKind,
    timestamp,
  };
}

function compareConsoleReminders(a: ConsoleReminder, b: ConsoleReminder): number {
  const rankDiff = STATUS_BUCKET_ORDER.indexOf(a.bucket) - STATUS_BUCKET_ORDER.indexOf(b.bucket);
  if (rankDiff !== 0) return rankDiff;

  const timeA = a.timestamp?.getTime() ?? 0;
  const timeB = b.timestamp?.getTime() ?? 0;
  if (timeA !== timeB) return timeB - timeA;

  return a.agentName.localeCompare(b.agentName);
}

function isBySliceInput(input: ConsoleRemindersInput): input is ConsoleRemindersBySliceInput {
  return (
    typeof input === "object" &&
    input !== null &&
    "agents" in input &&
    "workspaces" in input &&
    Boolean((input as ConsoleRemindersBySliceInput).agents) &&
    Boolean((input as ConsoleRemindersBySliceInput).workspaces)
  );
}

function normalizeRemindersInput(input: ConsoleRemindersInput): {
  serverId: string;
  agents?: Map<string, Agent>;
  workspaces?: Map<string, WorkspaceDescriptor>;
  pendingPermissions?: Map<string, PendingPermission>;
}[] {
  if (isBySliceInput(input)) {
    const serverIds = new Set([...Object.keys(input.agents), ...Object.keys(input.workspaces)]);
    return Array.from(serverIds).map((serverId) => ({
      serverId,
      agents: input.agents[serverId],
      workspaces: input.workspaces[serverId],
      pendingPermissions: input.pendingPermissions?.[serverId],
    }));
  }

  const sessions = input as Record<string, ConsoleRemindersServerEntry | undefined>;
  return Object.entries(sessions).map(([serverId, entry]) => ({
    serverId,
    agents: entry?.agents,
    workspaces: entry?.workspaces,
    pendingPermissions: entry?.pendingPermissions,
  }));
}

export function selectConsoleReminders(
  input: ConsoleRemindersInput,
  t: TFunction,
): ConsoleRemindersResult {
  const reminders: ConsoleReminder[] = [];
  const servers = normalizeRemindersInput(input);

  for (const server of servers) {
    if (!server.agents) continue;

    for (const agent of server.agents.values()) {
      const reminder = createConsoleReminder(
        server.serverId,
        server.workspaces,
        agent,
        t,
        server.pendingPermissions,
      );
      if (reminder) {
        reminders.push(reminder);
      }
    }
  }

  reminders.sort(compareConsoleReminders);

  const displayReminders = reminders.slice(0, 3);
  const remainingCount = Math.max(0, reminders.length - 3);

  return {
    reminders,
    displayReminders,
    totalCount: reminders.length,
    remainingCount,
  };
}

export function useConsoleReminders(): ConsoleRemindersResult {
  const { t } = useTranslation();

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

  // THOR(approval-takeover): the resolved-request event updates this map before agent snapshots.
  const pendingPermissions = useSessionStore(
    useShallow((state) => {
      const result: Record<string, Map<string, PendingPermission>> = {};
      for (const [serverId, session] of Object.entries(state.sessions))
        result[serverId] = session.pendingPermissions;
      return result;
    }),
  );
  return useMemo(
    () =>
      selectConsoleReminders(
        { agents: serverAgents, workspaces: serverWorkspaces, pendingPermissions },
        t,
      ),
    [serverAgents, serverWorkspaces, pendingPermissions, t],
  );
}
