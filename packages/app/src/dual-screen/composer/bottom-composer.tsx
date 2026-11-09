import { useCallback, useMemo } from "react";
import { Text, View } from "react-native";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import { useShallow } from "zustand/shallow";
import { ComposerDock } from "@/composer/dock";
import { ComposerTrackBar } from "@/composer/tracks";
import { Composer } from "@/composer";
import {
  COMPOSER_PILL_MIN_HEIGHT,
  resolveComposerPillClearance,
  resolveComposerTrackControlClearance,
} from "@/composer/pill-styles";
import type { ComposerRetryPayload, ComposerSendFeedback } from "@/composer/submit";
import type { TextReplacement } from "@/composer/types";
import type { ComposerTextSource } from "@/composer/text-source";
import type { UserComposerAttachment } from "@/attachments/types";
import {
  useComposerEditingSession,
  useComposerTabFullscreen,
  ComposerEditingScope,
  ComposerEditingSession,
  WorkspaceComposerEditingSessionsProvider,
} from "@/composer/editing-session";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import { useAgentInputDraft } from "@/composer/draft/input-draft";
import { AgentTracks } from "@/panels/agent-tracks";
import { useParentAgentId } from "@/subagents/parent";
import { ActiveAgentComposer, DraftComposerSection } from "@/panels/agent-panel";
import { PaneProvider, type PaneContextValue } from "@/panels/pane-context";
import { useSessionStore } from "@/stores/session-store";
import {
  useWorkspaceLayoutStore,
  collectAllTabs,
  findPaneById,
} from "@/stores/workspace-layout-store";
import { buildDraftStoreKey } from "@/stores/draft-keys";
import { buildWorkspaceTabPersistenceKey, type WorkspaceTab } from "@/workspace-tabs/model";
import type { WorkspaceLayout } from "@/stores/workspace-layout-actions";
import { ConsoleShell } from "@/dual-screen/console";
import { useBottomSurfaceMetrics, useDualActive } from "@/dual-screen/dual-screen-store";
import { resolveOverlayCompactLayout } from "@/dual-screen/overlays/surface-compact";
import { useVisibleWorkspace } from "@/dual-screen/shared/visible-workspace";
import { sendFeedback, useSendFeedback } from "./feedback";
import { topComposerActions } from "@/composer/top-surface-actions";
import { BottomKeyboardShiftProvider } from "./keyboard-shift";
import {
  findComposerAgentTab,
  resolveBottomComposerTarget,
  type BottomComposerTarget,
} from "@/workspace-tabs/bottom-composer-target";

const noop = () => {};
/**
 * The overlay form factor for this screen's panels. Fixed, not measured: a `Modal` opened here
 * lands on the upper display, so overlays are always sheets however wide this surface is. The
 * composer's own layout keeps the measured `compact` value (`surface-compact.ts`).
 */
const OVERLAY_COMPACT_LAYOUT = resolveOverlayCompactLayout(true);
const emptyText: ComposerTextSource = { getSnapshot: () => "", subscribe: () => noop };
const emptyReplacement: TextReplacement = { kind: "initial", key: "disabled", text: "" };
const emptyAttachments: UserComposerAttachment[] = [];

export function BottomComposerScreen() {
  const visible = useVisibleWorkspace();
  const active = useDualActive();
  const surface = useBottomSurfaceMetrics();
  const selection = visible.ready ? visible.selection : null;
  const workspaceKey = selection ? buildWorkspaceTabPersistenceKey(selection) : null;
  const layout = useWorkspaceLayoutStore((state) =>
    workspaceKey ? state.layoutByWorkspace[workspaceKey] : undefined,
  );
  const tab = useMemo(() => {
    if (!layout) return null;
    const id = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
    return collectAllTabs(layout.root).find((item) => item.tabId === id) ?? null;
  }, [layout]);
  const target = active ? resolveBottomComposerTarget(layout) : null;
  if (!active) return null;
  return (
    <BottomKeyboardShiftProvider>
      <BottomDock
        selection={selection}
        workspaceKey={workspaceKey}
        layout={layout}
        tab={tab}
        target={target}
        compact={surface ? surface.widthDp < 600 : true}
        surfaceHeight={surface?.heightDp}
      />
    </BottomKeyboardShiftProvider>
  );
}

interface BottomDockProps {
  selection: ActiveWorkspaceSelection | null;
  workspaceKey: string | null;
  layout: WorkspaceLayout | undefined;
  tab: WorkspaceTab | null;
  target: BottomComposerTarget | null;
  compact: boolean;
  surfaceHeight?: number;
}

/**
 * The lower surface's single dock.
 *
 * THOR(approval-takeover): this component is not keyed and does not branch on the target, so
 * `ConsoleShell` — and the approval takeover host with its queue and restore baseline inside it —
 * keeps one instance while the upper screen changes tab, changes workspace, or drops into the gap
 * before the next workspace is ready. Keying the dock by the target rebuilt the host at the agent
 * it had just navigated to, so a finished takeover restored that agent instead of the tab the user
 * left. Only the composer slot below is keyed, which is where a target change belongs.
 */
function BottomDock({
  selection,
  workspaceKey,
  layout,
  tab,
  target,
  compact,
  surfaceHeight,
}: BottomDockProps) {
  const fullscreen = useComposerTabFullscreen(workspaceKey ?? "", tab?.tabId ?? null);
  const focused =
    selection && workspaceKey && layout && tab && target
      ? {
          selection,
          workspaceKey,
          layout,
          tab,
          target,
          commandTab:
            target.kind === "agent" && tab.target.kind !== "agent"
              ? findComposerAgentTab(layout, target.agentId)
              : tab,
        }
      : null;
  return (
    <WorkspaceComposerEditingSessionsProvider workspaceKey={workspaceKey ?? ""}>
      <ComposerEditingScope
        tabId={tab?.tabId ?? ""}
        targetKey={tab ? JSON.stringify(tab.target) : ""}
      >
        <ComposerDock fullscreen={fullscreen} compactLayout={compact}>
          <ConsoleShell showReservedInputArea={false} />
          {focused ? (
            <FocusedComposer
              key={`${focused.workspaceKey}:${focused.tab.tabId}:${JSON.stringify(focused.tab.target)}`}
              selection={focused.selection}
              workspaceKey={focused.workspaceKey}
              tab={focused.tab}
              commandTab={focused.commandTab}
              target={focused.target}
              compact={compact}
              surfaceHeight={surfaceHeight}
            />
          ) : (
            <DisabledComposer
              serverId={selection?.serverId ?? ""}
              workspaceId={selection?.workspaceId}
              compact={compact}
            />
          )}
        </ComposerDock>
      </ComposerEditingScope>
    </WorkspaceComposerEditingSessionsProvider>
  );
}

function DisabledComposer({
  serverId,
  workspaceId,
  compact,
}: {
  serverId: string;
  workspaceId?: string;
  compact: boolean;
}) {
  // THOR(approval-takeover): the dock keeps one editing scope for the whole surface, so a disabled
  // composer has to bring its own session; otherwise the scope would register a placeholder tab in
  // the shared editing-session store while no workspace is focused.
  const session = useMemo(() => new ComposerEditingSession(), []);
  return (
    <View pointerEvents="none" testID="bottom-composer-disabled">
      <Composer
        agentId=""
        editingSession={session}
        serverId={serverId}
        workspaceId={workspaceId}
        isPaneFocused={false}
        isBottomSurface
        isCompactLayout={compact}
        readOnly
        placeholder=""
        cwd=""
        textSource={emptyText}
        textReplacement={emptyReplacement}
        attachments={emptyAttachments}
        onChangeText={noop}
        onChangeAttachments={noop}
        clearDraft={noop}
      />
    </View>
  );
}
function FocusedComposer({
  selection,
  workspaceKey,
  tab,
  commandTab,
  target,
  compact,
  surfaceHeight,
}: {
  selection: ActiveWorkspaceSelection;
  workspaceKey: string;
  tab: WorkspaceTab;
  commandTab: WorkspaceTab | null;
  target: BottomComposerTarget;
  compact: boolean;
  surfaceHeight?: number;
}) {
  const session = useComposerEditingSession("chat");
  const pane = useMemo<PaneContextValue>(() => {
    const store = useWorkspaceLayoutStore.getState();
    const open = (next: WorkspaceTab["target"]) => {
      store.openTab({ workspaceKey, target: next, intent: "reveal" });
    };
    return {
      ...selection,
      host: "main",
      tabId: commandTab?.tabId ?? "",
      target: commandTab?.target ?? tab.target,
      state: commandTab?.state,
      openTab: open,
      openPreferredTarget: open,
      closeCurrentTab: () => store.closeTab(workspaceKey, commandTab?.tabId ?? ""),
      retargetCurrentTab: (next) => {
        if (commandTab) store.replaceTab(workspaceKey, commandTab.tabId, next);
        else store.openTab({ workspaceKey, target: next, intent: "new" });
      },
      setCurrentTabState: (state) =>
        store.setTabState(workspaceKey, commandTab?.tabId ?? "", state),
      openFileInWorkspace: ({ location }) => open({ kind: "file", ...location }),
      openImportSheet: noop,
    };
  }, [selection, tab, commandTab, workspaceKey]);
  return (
    <PaneProvider value={pane}>
      {target.kind === "draft" ? (
        <DraftForDock
          target={target}
          selection={selection}
          session={session}
          compact={compact}
          surfaceHeight={surfaceHeight}
        />
      ) : (
        <AgentComposer
          key={`${selection.serverId}:${target.agentId}`}
          serverId={selection.serverId}
          workspaceId={selection.workspaceId}
          agentId={target.agentId}
          tabId={tab.tabId}
          session={session}
          compact={compact}
          surfaceHeight={surfaceHeight}
        />
      )}
    </PaneProvider>
  );
}

function DraftForDock({
  target,
  selection,
  session,
  compact,
  surfaceHeight,
}: {
  target: Extract<BottomComposerTarget, { kind: "draft" }>;
  selection: { serverId: string; workspaceId: string };
  session: ReturnType<typeof useComposerEditingSession>;
  compact: boolean;
  surfaceHeight?: number;
}) {
  const draft = useMemo(
    () => ({
      tabId: target.tabId,
      workspaceId: selection.workspaceId,
      draftId: target.target.draftId,
      setup: target.target.setup,
    }),
    [selection.workspaceId, target],
  );
  const { onSendStart, feedbackContent } = useFeedback(
    selection.serverId,
    target.tabId,
    JSON.stringify(target.target),
    compact,
  );
  return (
    <View style={styles.composerGroup}>
      <View style={[styles.trackRail, { height: trackRailHeight(compact) }]} testID="track-rail">
        <ComposerTrackBar>{feedbackContent}</ComposerTrackBar>
      </View>
      <DraftComposerSection
        serverId={selection.serverId}
        draft={draft}
        isPaneFocused
        editingSession={session}
        isBottomSurface
        compactLayout={compact}
        surfaceHeight={surfaceHeight}
        onSendStart={onSendStart}
      />
    </View>
  );
}

function AgentComposer({
  serverId,
  workspaceId,
  agentId,
  tabId,
  session,
  compact,
  surfaceHeight,
}: {
  serverId: string;
  workspaceId: string;
  agentId: string;
  tabId: string;
  session: ReturnType<typeof useComposerEditingSession>;
  compact: boolean;
  surfaceHeight?: number;
}) {
  const { t } = useTranslation();
  const agent = useSessionStore(
    useShallow((state) => {
      const value =
        state.sessions[serverId]?.agents?.get(agentId) ??
        state.sessions[serverId]?.agentDetails?.get(agentId);
      return value ? { title: value.title, cwd: value.cwd, archivedAt: value.archivedAt } : null;
    }),
  );
  const draft = useAgentInputDraft({ draftKey: buildDraftStoreKey({ serverId, agentId }) });
  const parentAgentId = useParentAgentId(serverId, agentId);
  const focusUpper = useCallback(
    () => topComposerActions.focus(serverId, agentId),
    [serverId, agentId],
  );
  const submitUpper = useCallback(
    () => topComposerActions.submit(serverId, agentId),
    [serverId, agentId],
  );
  const sentUpper = useCallback(
    () => topComposerActions.sent(serverId, agentId),
    [serverId, agentId],
  );
  const { onSendStart, feedbackContent } = useFeedback(serverId, tabId, agentId, compact);
  if (!agent || agent.archivedAt)
    return <DisabledComposer serverId={serverId} workspaceId={workspaceId} compact={compact} />;
  return (
    <View style={styles.composerGroup}>
      <View style={[styles.trackRail, { height: trackRailHeight(compact) }]} testID="track-rail">
        <AgentTracks
          serverId={serverId}
          workspaceId={workspaceId}
          agentId={agentId}
          parentAgentId={parentAgentId}
          isBottomSurface
          // THOR(bottom-overlays): layout follows this surface's measured width, panels are sheets.
          compactLayout={compact}
          overlayCompactLayout={OVERLAY_COMPACT_LAYOUT}
          trailingContent={feedbackContent}
        />
      </View>
      <ActiveAgentComposer
        serverId={serverId}
        agentId={agentId}
        cwd={agent.cwd}
        isPaneFocused
        isSubmitLoading={false}
        agentInputDraft={draft}
        editingSession={session}
        onAttentionInputFocus={focusUpper}
        onAttentionPromptSend={sentUpper}
        onComposerHeightChange={noop}
        onMessageSent={submitUpper}
        onSendStart={onSendStart}
        isBottomSurface
        compactLayout={compact}
        surfaceHeight={surfaceHeight}
        placeholder={t("composer.bottom.reply", {
          agent: agent.title || t("agentList.fallbackTitle"),
        })}
      />
    </View>
  );
}

// THOR(bottom-composer): The rail is the shared pill rail, so it reserves the pill floor plus the
// rail's own clearances instead of a height its own pills can outgrow.
function trackRailHeight(compact: boolean) {
  return resolveComposerTrackControlClearance(compact);
}

// THOR(bottom-composer): A failed send is a button, so it takes a touch target from the same pill
// geometry while its text keeps the rail's appearance.
function feedbackHitHeight(compact: boolean) {
  return COMPOSER_PILL_MIN_HEIGHT + resolveComposerPillClearance(compact);
}

function useFeedback(serverId: string, tabId: string, target: string, compact: boolean) {
  const { t } = useTranslation();
  const feedbackKey = JSON.stringify([serverId, tabId]);
  const feedback = useSendFeedback(feedbackKey);
  const onSendStart = useMemo<ComposerSendFeedback>(
    () =>
      Object.assign(
        () => {
          const ticket = sendFeedback.start(feedbackKey, target);
          return (result: "submitted" | "failed", payload: ComposerRetryPayload) => {
            sendFeedback.finish(
              feedbackKey,
              ticket,
              result === "submitted" ? "sent" : "failed",
              payload,
            );
          };
        },
        {
          register: (retry: (payload: ComposerRetryPayload) => void) =>
            sendFeedback.register(feedbackKey, target, retry),
        },
      ),
    [feedbackKey, target],
  );
  const retry = useCallback(() => sendFeedback.retry(feedbackKey), [feedbackKey]);
  const feedbackContent = useMemo(() => {
    if (!feedback) return null;
    const labels = {
      sending: t("composer.bottom.sending"),
      sent: t("composer.bottom.sent"),
      failed: t("composer.bottom.failed"),
    };
    return (
      <PressHighlight
        accessibilityRole="button"
        disabled={feedback.status !== "failed"}
        onPress={retry}
        style={[styles.feedbackButton, { minHeight: feedbackHitHeight(compact) }]}
      >
        <Text style={styles.feedback}>{labels[feedback.status]}</Text>
      </PressHighlight>
    );
  }, [compact, feedback, retry, t]);
  return { onSendStart, feedbackContent };
}

const styles = StyleSheet.create((theme) => ({
  composerGroup: { flexGrow: 1, flexShrink: 1 },
  trackRail: { flexShrink: 0 },
  feedbackButton: { justifyContent: "center" },
  feedback: { color: theme.colors.foregroundMuted, fontSize: theme.fontSize.sm },
}));
