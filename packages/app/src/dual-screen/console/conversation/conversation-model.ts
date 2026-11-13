import type { Agent, SessionState } from "@/stores/session-store";
import { selectAgentTurnPresentation } from "@/stores/session-store";
import type { AgentScreenAgent } from "@/hooks/use-agent-screen-state-machine";
import type { StreamItem } from "@/types/stream";
import type { TurnPresentation } from "@/timeline/turn-liveness";
import type { ConsoleConversation } from "../console-tab-store";

/**
 * How much of the timeline the lower conversation renders. The page exists to glance at an agent
 * and answer it, not to read a long transcript (P2-UX §3c), and the upper screen may be streaming
 * into the same store at the same time.
 */
export const BOTTOM_CONVERSATION_RECENT_ITEMS = 20;

/**
 * The newest items, in the order the timeline renders them. The upstream view owns layout,
 * disclosure and the end pin; the lower screen only decides how much of the tail it hands over.
 */
export function sliceRecentConversationItems(items: readonly StreamItem[]): StreamItem[] {
  if (items.length <= BOTTOM_CONVERSATION_RECENT_ITEMS) {
    return [...items];
  }
  return items.slice(items.length - BOTTOM_CONVERSATION_RECENT_ITEMS);
}

/** The conversation's agent, from whichever of the session's two agent maps has it. */
export function selectConversationAgent(
  session: SessionState | undefined,
  conversation: ConsoleConversation,
): Agent | null {
  return (
    session?.agents.get(conversation.agentId) ??
    session?.agentDetails.get(conversation.agentId) ??
    null
  );
}

/**
 * The agent described the way `AgentStreamView` wants it. The upper panel builds the same shape
 * from its screen state machine; the lower screen has no such machine and reads the store.
 */
export function toConversationStreamAgent(agent: Agent, serverId: string): AgentScreenAgent {
  return {
    serverId,
    id: agent.id,
    provider: agent.provider,
    status: agent.status,
    cwd: agent.cwd,
    workspaceId: agent.workspaceId,
    capabilities: agent.capabilities,
    currentModeId: agent.currentModeId,
    model: agent.model,
    thinkingOptionId: agent.thinkingOptionId,
    runtimeInfo: agent.runtimeInfo,
    options: agent.options,
    controls: agent.controls,
    lastError: agent.lastError ?? null,
    projectPlacement: agent.projectPlacement ?? null,
  };
}

/** Same turn liveness the upper panel derives, from the same selector. */
export function selectConversationTurnPresentation(
  session: SessionState | undefined,
  conversation: ConsoleConversation,
): TurnPresentation {
  return selectAgentTurnPresentation(session, conversation.agentId);
}

/**
 * A tab id for the conversation when the agent has no tab on the upper screen. It only keys
 * composer state and send feedback on this surface, so it never collides with a real tab id.
 */
export function buildConversationTabId(conversation: ConsoleConversation): string {
  return `bottom-conversation:${conversation.serverId}:${conversation.agentId}`;
}
