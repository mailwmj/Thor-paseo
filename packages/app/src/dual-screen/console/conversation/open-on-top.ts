import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useConsoleTabStore, type ConsoleConversation } from "../console-tab-store";

/**
 * P2-33: "send this agent to the upper screen" — the one path off the lower conversation page.
 *
 * The page's own "↑ open on top" button and the pad's X are the same action, so both go through
 * here: one of them closing the page and the other leaving it open would be two answers to one
 * question.
 */
export function openConversationOnTop(conversation: ConsoleConversation): void {
  useConsoleTabStore.getState().closeConversation();
  navigateToAgent({
    serverId: conversation.serverId,
    agentId: conversation.agentId,
    workspaceId: conversation.workspaceId,
  });
}
