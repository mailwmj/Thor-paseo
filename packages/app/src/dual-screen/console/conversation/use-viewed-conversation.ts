import { useEffect, useLayoutEffect } from "react";
import { useSessionStore } from "@/stores/session-store";
import { getHostRuntimeStore } from "@/runtime/host-runtime";

/**
 * The conversation's agent becomes a viewed agent while the page is open. The upper workspace
 * publishes only the agents of its own panes, so without this the lower screen would show an
 * empty timeline for an agent the upper screen does not have open. Same contract as the sheet
 * pane's own `useViewedSheetAgent`: prepare the cached tail, join the membership, leave on close.
 */
export function useViewedConversationAgent(input: {
  sourceId: string;
  serverId: string;
  agentId: string;
}): void {
  const { sourceId, serverId, agentId } = input;
  const viewedTimelineSync = useSessionStore(
    (state) => state.sessions[serverId]?.viewedTimelineSync ?? null,
  );

  useEffect(() => {
    void getHostRuntimeStore()
      .prepareAgentTimeline(serverId, agentId)
      .catch(() => undefined);
  }, [agentId, serverId]);

  useLayoutEffect(() => {
    if (!viewedTimelineSync) return;
    viewedTimelineSync.replaceVisibleAgentIds(sourceId, [agentId]);
    return () => viewedTimelineSync.replaceVisibleAgentIds(sourceId, []);
  }, [agentId, sourceId, viewedTimelineSync]);
}
