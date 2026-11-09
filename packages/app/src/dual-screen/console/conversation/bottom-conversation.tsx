import { useCallback, useEffect, useMemo, useRef } from "react";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowUp } from "lucide-react-native";
import { useShallow } from "zustand/shallow";
import { DensityIcon } from "@/components/ui/density-icon";
import { PressHighlight } from "@/components/ui/press-highlight";
import { AgentStreamView, type AgentStreamViewHandle } from "@/agent-stream/view";
import { useAgentStreamTail } from "@/agent-stream/use-agent-stream-tail";
import { useSessionStore } from "@/stores/session-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { density } from "@/styles/density";
import type { PendingPermission } from "@/types/shared";
import { useConsoleTabStore, type ConsoleConversation } from "../console-tab-store";
// THOR(approval-takeover): the pending request's card lives in this page (P2-28).
import { BottomApprovalCard } from "../approval/bottom-approval-card";
import {
  buildConversationTabId,
  selectConversationAgent,
  selectConversationTurnPresentation,
  sliceRecentConversationItems,
  toConversationStreamAgent,
} from "./conversation-model";
import { useViewedConversationAgent } from "./use-viewed-conversation";

/** The request card is rendered below the transcript; the timeline itself gets none. */
const NO_PENDING_PERMISSIONS: Map<string, PendingPermission> = new Map();

/**
 * P2-UX §3c: a glance at another agent that does not disturb the upper screen. The header is the
 * whole navigation story — back to the tab it was entered from, or hand the agent to the upper
 * screen — and the body is the upstream timeline, cut to its newest items.
 */
export function BottomConversationPage({ conversation }: { conversation: ConsoleConversation }) {
  const { t } = useTranslation();
  const closeConversation = useConsoleTabStore((state) => state.closeConversation);
  const serverId = conversation.serverId;
  const agentId = conversation.agentId;

  const agent = useSessionStore((state) =>
    selectConversationAgent(state.sessions[serverId], conversation),
  );
  const turnPresentation = useSessionStore(
    useShallow((state) =>
      selectConversationTurnPresentation(state.sessions[serverId], conversation),
    ),
  );
  const title = agent?.title?.trim() || t("agentList.fallbackTitle");
  const streamAgent = useMemo(
    () => (agent ? toConversationStreamAgent(agent, serverId) : null),
    [agent, serverId],
  );
  const tail = useAgentStreamTail(serverId, agentId);
  const streamItems = useMemo(() => sliceRecentConversationItems(tail ?? []), [tail]);
  const tabId = buildConversationTabId(conversation);
  const streamRef = useRef<AgentStreamViewHandle | null>(null);

  useViewedConversationAgent({ sourceId: tabId, serverId, agentId });

  // A page that opens mid-conversation starts at the newest message, like the upper screen does.
  // Only the agent change re-anchors: later store updates must not pull the reader off a message.
  useEffect(() => {
    streamRef.current?.scrollToBottom("jump-to-bottom");
  }, [agentId]);

  // "↑ Open on top" is the only path that moves the upper screen from here.
  const handleOpenOnTop = useCallback(() => {
    closeConversation();
    navigateToAgent({ serverId, agentId, workspaceId: conversation.workspaceId });
  }, [agentId, closeConversation, conversation.workspaceId, serverId]);

  return (
    <View style={styles.page} testID="console-conversation">
      <View style={styles.header}>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("common.actions.back")}
          onPress={closeConversation}
          testID="console-conversation-back"
          style={styles.backButton}
        >
          <DensityIcon icon={ArrowLeft} size="md" color="foregroundMuted" />
        </PressHighlight>
        <Text style={styles.title} numberOfLines={1} testID="console-conversation-title">
          {title}
        </Text>
        <PressHighlight
          accessibilityRole="button"
          accessibilityLabel={t("console.conversation.openOnTop")}
          onPress={handleOpenOnTop}
          testID="console-conversation-open-on-top"
          style={styles.openOnTopButton}
        >
          <DensityIcon icon={ArrowUp} size="sm" color="foregroundMuted" />
          <Text style={styles.openOnTopLabel} numberOfLines={1}>
            {t("console.conversation.openOnTop")}
          </Text>
        </PressHighlight>
      </View>
      <View style={styles.stream} testID="console-conversation-stream">
        {streamAgent ? (
          <AgentStreamView
            ref={streamRef}
            agentId={agentId}
            serverId={serverId}
            context={streamAgent}
            streamItems={streamItems}
            pendingPermissions={NO_PENDING_PERMISSIONS}
            turnPresentation={turnPresentation}
          />
        ) : null}
      </View>
      <BottomApprovalCard serverId={serverId} agentId={agentId} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  page: {
    flex: 1,
    minHeight: 0,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[1.5],
    flexShrink: 0,
  },
  backButton: {
    width: density.iconButton,
    height: density.iconButton,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  title: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minWidth: 0,
    textAlign: "center",
    fontSize: theme.fontSize.base,
    color: theme.colors.foreground,
    fontWeight: theme.fontWeight.medium,
  },
  openOnTopButton: {
    minHeight: density.rowHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
  },
  openOnTopLabel: {
    fontSize: theme.fontSize.sm,
    color: theme.colors.foregroundMuted,
  },
  stream: {
    flex: 1,
    minHeight: 0,
  },
}));
