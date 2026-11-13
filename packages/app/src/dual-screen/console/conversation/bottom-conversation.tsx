import { useCallback, useEffect, useMemo, useRef } from "react";
import { Text, View, type LayoutChangeEvent } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowUp } from "lucide-react-native";
import { useShallow } from "zustand/shallow";
import { PressHighlight } from "@/components/ui/press-highlight";
import { AgentStreamView, type AgentStreamViewHandle } from "@/agent-stream/view";
import { useAgentStreamTail } from "@/agent-stream/use-agent-stream-tail";
import { useSessionStore } from "@/stores/session-store";
import { projectNameForWorkspace } from "@/hooks/sidebar-workspaces-view-model";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import type { PendingPermission } from "@/types/shared";
import { THOR_BOTTOM, thorBottomType } from "../../shared/thor-ui";
import { useThorFocusable } from "../../focus/thor-focus-scope";
import { consoleAgentBucket, consoleNeedsInputKind, consoleStatusWord } from "../agent-status-word";
import { useConsoleTabStore, type ConsoleConversation } from "../console-tab-store";
// THOR(approval-takeover): the pending request's card lives in this page and takes its whole body
// (F-02), so the page also reads it to step the message list aside.
import { BottomApprovalCard, useApprovalCardFor } from "../approval/bottom-approval-card";
import {
  buildConversationTabId,
  selectConversationAgent,
  selectConversationTurnPresentation,
  sliceRecentConversationItems,
  toConversationStreamAgent,
} from "./conversation-model";
import { useViewedConversationAgent } from "./use-viewed-conversation";

/** The cursor ids of the page's two header controls (UX-v2 card S-12). */
export function conversationBackFocusId(): string {
  return "console-conversation-back-focus";
}

export function conversationOpenOnTopFocusId(): string {
  return "console-conversation-open-on-top-focus";
}

/** `theme.borderRadius.lg`; a stylesheet value cannot be read outside one. */
const HEADER_FOCUS_RADIUS = 8;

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
  // UX-v2 card S-08: the header's second line says where the agent lives and what it is doing.
  const projectName = useSessionStore((state) => {
    const workspaceId = agent?.workspaceId;
    if (!workspaceId) return "";
    const workspace = state.sessions[serverId]?.workspaces.get(workspaceId);
    return workspace ? projectNameForWorkspace(workspace) : "";
  });
  const statusWord = agent
    ? consoleStatusWord(
        consoleAgentBucket(agent),
        consoleAgentBucket(agent) === "needs_input"
          ? consoleNeedsInputKind(agent.pendingPermissions)
          : null,
        t,
      )
    : null;
  const meta = [projectName, statusWord?.label].filter(Boolean).join(" · ");
  const streamAgent = useMemo(
    () => (agent ? toConversationStreamAgent(agent, serverId) : null),
    [agent, serverId],
  );
  const tail = useAgentStreamTail(serverId, agentId);
  const streamItems = useMemo(() => sliceRecentConversationItems(tail ?? []), [tail]);
  const tabId = buildConversationTabId(conversation);
  const streamRef = useRef<AgentStreamViewHandle | null>(null);
  // THOR(ux-v2/F-02): the card owns everything below the page header while a request is pending, so
  // the transcript is not rendered at all; it returns at its newest message when the queue empties.
  const approval = useApprovalCardFor(serverId, agentId);
  const cardWasShowing = useRef(false);
  // The page's own height still matters: the keyboard shrinks it and the newest message must stay
  // in view (THOR(bottom-keyboard)).
  const pageHeight = useRef(0);
  const measurePage = useCallback((event: LayoutChangeEvent) => {
    const { height } = event.nativeEvent.layout;
    const previous = pageHeight.current;
    pageHeight.current = height;
    if (previous > 0 && height < previous) streamRef.current?.scrollToBottom("jump-to-bottom");
  }, []);

  useViewedConversationAgent({ sourceId: tabId, serverId, agentId });

  // A page that opens mid-conversation starts at the newest message, like the upper screen does.
  // Only the agent change re-anchors: later store updates must not pull the reader off a message.
  useEffect(() => {
    streamRef.current?.scrollToBottom("jump-to-bottom");
  }, [agentId]);

  const showingCard = approval !== null;
  useEffect(() => {
    if (cardWasShowing.current && !showingCard) {
      streamRef.current?.scrollToBottom("jump-to-bottom");
    }
    cardWasShowing.current = showingCard;
  }, [showingCard]);

  // "↑ Open on top" is the only path that moves the upper screen from here.
  const handleOpenOnTop = useCallback(() => {
    closeConversation();
    navigateToAgent({ serverId, agentId, workspaceId: conversation.workspaceId });
  }, [agentId, closeConversation, conversation.workspaceId, serverId]);

  // UX-v2 card S-12: the header's two controls are stops. The page's first stop is the input area,
  // which the composer registers below this page (see `bottom-composer.tsx`).
  const backFocusable = useThorFocusable({
    id: conversationBackFocusId(),
    onActivate: closeConversation,
    radius: HEADER_FOCUS_RADIUS,
  });
  const openOnTopFocusable = useThorFocusable({
    id: conversationOpenOnTopFocusId(),
    onActivate: handleOpenOnTop,
    radius: HEADER_FOCUS_RADIUS,
  });

  return (
    <View style={styles.page} testID="console-conversation" onLayout={measurePage}>
      {/* The 1px bottom border is the message list's top edge: scrolled content is cut by it. */}
      <View style={styles.header}>
        <PressHighlight
          ref={backFocusable.ref}
          onLayout={backFocusable.onLayout}
          accessibilityRole="button"
          accessibilityLabel={t("common.actions.back")}
          onPress={closeConversation}
          testID="console-conversation-back"
          style={styles.backButton}
        >
          <ArrowLeft
            size={styles.backIcon.width}
            color={styles.backIcon.color}
            strokeWidth={styles.backIcon.strokeWidth}
          />
        </PressHighlight>
        <View style={styles.titleColumn}>
          <Text style={styles.title} numberOfLines={1} testID="console-conversation-title">
            {title}
          </Text>
          {meta ? (
            <Text style={styles.meta} numberOfLines={1} testID="console-conversation-meta">
              {projectName ? <>{projectName} · </> : null}
              {statusWord ? (
                <Text style={styles[statusWord.colorKey]}>{statusWord.label}</Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        <PressHighlight
          ref={openOnTopFocusable.ref}
          onLayout={openOnTopFocusable.onLayout}
          accessibilityRole="button"
          accessibilityLabel={t("console.conversation.openOnTop")}
          onPress={handleOpenOnTop}
          testID="console-conversation-open-on-top"
          style={styles.openOnTopButton}
        >
          <ArrowUp
            size={styles.openOnTopIcon.width}
            color={styles.openOnTopIcon.color}
            strokeWidth={styles.openOnTopIcon.strokeWidth}
          />
          <Text style={styles.openOnTopLabel} numberOfLines={1}>
            {t("console.conversation.openOnTop")}
          </Text>
        </PressHighlight>
      </View>
      {showingCard ? null : (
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
      )}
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
    height: THOR_BOTTOM.pageHeaderHeight,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[2],
    paddingHorizontal: THOR_BOTTOM.gutter,
    borderBottomWidth: theme.borderWidth[1],
    borderColor: theme.colors.border,
    flexShrink: 0,
    overflow: "hidden",
  },
  backButton: {
    width: THOR_BOTTOM.minTarget,
    height: THOR_BOTTOM.minTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.borderRadius.lg,
  },
  backIcon: {
    width: theme.iconSize.lg,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
  },
  titleColumn: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  title: {
    // 卡片 R1-08: 页头标题和上游 `ScreenTitle` 一样是 `base`，和副标题（`sm`）拉开一级。
    fontSize: theme.fontSize[thorBottomType.primary],
    fontWeight: theme.fontWeight.medium,
    color: theme.colors.foreground,
  },
  meta: {
    fontSize: theme.fontSize[thorBottomType.label],
    color: theme.colors.foregroundMuted,
  },
  statusWarning: {
    color: theme.colors.statusWarning,
  },
  statusDanger: {
    color: theme.colors.statusDanger,
  },
  statusSuccess: {
    color: theme.colors.statusSuccess,
  },
  statusDotRunning: {
    color: theme.colors.statusDotRunning,
  },
  foregroundMuted: {
    color: theme.colors.foregroundMuted,
  },
  openOnTopButton: {
    minHeight: THOR_BOTTOM.minTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing[1],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.md,
  },
  openOnTopIcon: {
    width: theme.iconSize.md,
    color: theme.colors.foregroundMuted,
    strokeWidth: 1.5,
  },
  openOnTopLabel: {
    // 卡片 R1-08: 这是按钮文字，不是列表行的次文字，尺寸留在上游的 `base`。
    fontSize: theme.fontSize.base,
    color: theme.colors.foregroundMuted,
  },
  stream: {
    flex: 1,
    minHeight: 0,
  },
}));
