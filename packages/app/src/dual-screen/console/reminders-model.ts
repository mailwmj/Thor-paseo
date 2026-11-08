import { useSessionStore, type Agent, type SessionState } from "@/stores/session-store";
import { deriveSidebarStateBucket, type SidebarStateBucket } from "@/utils/sidebar-agent-state";

export type ConsoleReminderBucket = "needs_input" | "failed" | "attention";

export interface ConsoleReminder {
  id: string;
  serverId: string;
  agentId: string;
  workspaceId?: string;
  bucket: ConsoleReminderBucket;
  projectName: string;
  agentName: string;
  title: string;
  summary: string;
  timestamp: Date | null;
}

export interface ConsoleRemindersResult {
  reminders: ConsoleReminder[];
  displayReminders: ConsoleReminder[];
  totalCount: number;
  remainingCount: number;
}

const BUCKET_ORDER_RANK: Record<ConsoleReminderBucket, number> = {
  needs_input: 0,
  failed: 1,
  attention: 2,
};

function isReminderBucket(bucket: SidebarStateBucket): bucket is ConsoleReminderBucket {
  return bucket === "needs_input" || bucket === "failed" || bucket === "attention";
}

function resolveAgentSummary(
  agent: Agent,
  bucket: ConsoleReminderBucket,
  t?: (key: string) => string,
): string {
  if (bucket === "needs_input") {
    const firstPerm = agent.pendingPermissions?.[0];
    return (
      firstPerm?.title ||
      firstPerm?.description ||
      firstPerm?.name ||
      (t ? t("sidebar.statusBucket.needsInput") : "Needs input")
    );
  }
  if (bucket === "failed") {
    return agent.lastError || (t ? t("sidebar.statusBucket.failed") : "Failed");
  }
  return t ? t("sidebar.statusBucket.readyToReview") : "Ready to review";
}

function createConsoleReminder(
  session: SessionState,
  agent: Agent,
  t?: (key: string) => string,
): ConsoleReminder | null {
  if (agent.archivedAt || agent.background) return null;

  const bucket = deriveSidebarStateBucket({
    status: agent.status,
    pendingPermissionCount: agent.pendingPermissions?.length ?? 0,
    requiresAttention: agent.requiresAttention,
    attentionReason: agent.attentionReason,
    backgroundWork: agent.backgroundWork,
  });

  if (!isReminderBucket(bucket)) return null;

  const workspace = agent.workspaceId ? session.workspaces?.get(agent.workspaceId) : undefined;
  const projectName =
    workspace?.projectCustomName || workspace?.projectDisplayName || workspace?.name || "";
  const agentName = agent.title || agent.id.slice(0, 8);
  const title = projectName ? `${projectName} · ${agentName}` : agentName;
  const summary = resolveAgentSummary(agent, bucket, t);
  const timestamp = agent.attentionTimestamp ?? agent.lastActivityAt ?? agent.updatedAt ?? null;

  return {
    id: `${agent.serverId}:${agent.id}`,
    serverId: agent.serverId,
    agentId: agent.id,
    workspaceId: agent.workspaceId,
    bucket,
    projectName,
    agentName,
    title,
    summary,
    timestamp,
  };
}

function compareConsoleReminders(a: ConsoleReminder, b: ConsoleReminder): number {
  const rankDiff = BUCKET_ORDER_RANK[a.bucket] - BUCKET_ORDER_RANK[b.bucket];
  if (rankDiff !== 0) return rankDiff;

  const timeA = a.timestamp?.getTime() ?? 0;
  const timeB = b.timestamp?.getTime() ?? 0;
  if (timeA !== timeB) return timeB - timeA;

  return a.title.localeCompare(b.title);
}

export function selectConsoleReminders(
  sessions: Record<string, SessionState | undefined>,
  t?: (key: string) => string,
): ConsoleRemindersResult {
  const reminders: ConsoleReminder[] = [];

  for (const session of Object.values(sessions)) {
    if (!session?.agents) continue;

    for (const agent of session.agents.values()) {
      const reminder = createConsoleReminder(session, agent, t);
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

export function useConsoleReminders(t?: (key: string) => string): ConsoleRemindersResult {
  const sessions = useSessionStore((state) => state.sessions);
  return selectConsoleReminders(sessions, t);
}
