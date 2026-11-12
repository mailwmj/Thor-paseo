import { navigateToAgent } from "@/utils/navigate-to-agent";

/**
 * P2-30: "open on top" — the one action a lower-screen row has on the upper screen.
 *
 * The row's menu carries it as an item and the pad's Y runs it, so both go through here: two ways
 * to ask for the same thing must not be able to name different agents.
 */
export function openAgentOnTop(input: {
  serverId: string;
  agentId: string;
  workspaceId: string | undefined;
}): void {
  navigateToAgent(input);
}
