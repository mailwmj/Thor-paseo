import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { PressHighlight } from "@/components/ui/press-highlight";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native-unistyles";
import { useShallow } from "zustand/shallow";
import { ComposerDock } from "@/composer/dock";
import { ComposerTrackBar } from "@/composer/tracks";
import { Composer } from "@/composer";
import { COMPOSER_PILL_MIN_HEIGHT, resolveComposerPillClearance } from "@/composer/pill-styles";
import type { ComposerRetryPayload, ComposerSendFeedback } from "@/composer/submit";
import type { TextReplacement } from "@/composer/types";
import type { ComposerTextSource } from "@/composer/text-source";
import type { UserComposerAttachment } from "@/attachments/types";
import {
  useComposerEditingSession,
  useComposerFullscreen,
  ComposerEditingScope,
  WorkspaceComposerEditingSessionsProvider,
} from "@/composer/editing-session";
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
import { ConsoleShell } from "@/dual-screen/console";
// THOR(compact-actions): a request card on the page takes the dock down to one line.
import { useRequestCardShowing } from "@/dual-screen/console/approval/bottom-approval-store";
import { dualLog } from "@/dual-screen/dual-screen-connection";
import {
  useConsoleTabStore,
  type ConsoleMoreSubpage,
} from "@/dual-screen/console/console-tab-store";
import { buildConversationTabId } from "@/dual-screen/console/conversation/conversation-model";
import {
  useBottomImeInset,
  useBottomSurfaceMetrics,
  useDualSurfaceMounted,
} from "@/dual-screen/dual-screen-store";
import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import { focusBottomEditor } from "./editor-focus";
import { subscribeBottomNoTargetHint } from "./no-target-hint";
import {
  IDLE_DATASET,
  SHAKE_DATASET,
  SHAKE_DURATION_MS,
  useRowShakeStyle,
} from "@/screens/settings/gamepad/row-shake";
import { ThorFocusScope } from "@/dual-screen/focus/thor-focus-scope";
import { ThorFocusTarget } from "@/dual-screen/focus/thor-focus-target";
import { resolveOverlayCompactLayout } from "@/dual-screen/overlays/surface-compact";
import { useVisibleWorkspace } from "@/dual-screen/shared/visible-workspace";
import { THOR_BOTTOM } from "@/dual-screen/shared/thor-ui";
import { sendFeedback, useSendFeedback } from "./feedback";
import { topComposerActions } from "@/composer/top-surface-actions";
import { BottomKeyboardShiftProvider } from "./keyboard-shift";
import { TerminalComposer } from "./terminal-composer";
import { NewWorkspaceComposer } from "./new-workspace-composer";
import { useTrackRail } from "./track-rail";
import { truncateReplyTitle } from "./reply-placeholder";
import {
  findComposerAgentTab,
  resolveBottomComposerTarget,
  type BottomComposerTarget,
} from "@/workspace-tabs/bottom-composer-target";

const noop = () => {};

/**
 * The scope hugs the composer instead of taking the dock slot's height like the shell's does: the
 * slot sizes to its content, so a growing child would collapse the composer.
 */
const composerFocusScopeStyle = { flexGrow: 0, flexShrink: 0, flexBasis: "auto" } as const;

/** The cursor id of the input dock, and the corner the ring takes around it (card S-12). */
export const COMPOSER_FOCUS_ID = "console-composer-focus";
const COMPOSER_FOCUS_RADIUS = 12;

/** X's handler, so A on the dock and X from anywhere reach the same editor (card S-12). */
function focusComposer(): void {
  focusBottomEditor();
}

/** Keys the composer's own state per target: an agent, a draft's identity, or a terminal. */
function resolveComposerTargetKey(target: BottomComposerTarget): string {
  if (target.kind === "draft") return JSON.stringify(target.target);
  if (target.kind === "terminal")
    return JSON.stringify({ kind: "terminal", terminalId: target.terminalId });
  return JSON.stringify({ kind: "agent", agentId: target.agentId });
}
/**
 * The overlay form factor for this screen's panels. Fixed, not measured: a `Modal` opened here
 * lands on the upper display, so overlays are always sheets however wide this surface is. The
 * composer's own layout keeps the measured `compact` value (`surface-compact.ts`).
 */
const OVERLAY_COMPACT_LAYOUT = resolveOverlayCompactLayout(true);
const emptyText: ComposerTextSource = { getSnapshot: () => "", subscribe: () => noop };
const emptyReplacement: TextReplacement = { kind: "initial", key: "disabled", text: "" };
const emptyAttachments: UserComposerAttachment[] = [];

// The dock resolves several existing targets and the new-workspace target in one place.
// eslint-disable-next-line complexity
export function BottomComposerScreen() {
  const [fullscreen, setFullscreen] = useState(false);
  const visible = useVisibleWorkspace();
  // THOR(bottom-suspend): the tree follows the surface, not the window. Backgrounding the app and
  // closing the Thor panel both suspend the window while the surface stays alive, and unmounting
  // the tree there threw away the open console page and the composer's editing session.
  const engaged = useDualSurfaceMounted();
  const surface = useBottomSurfaceMetrics();
  const conversation = useConsoleTabStore((state) => state.conversation);
  const newWorkspace = useConsoleTabStore((state) => state.newWorkspace);
  // P2-UX §3c: while the lower conversation page is open the editor talks to that agent, even
  // when the upper screen is showing someone else. Leaving the page restores the upper follow.
  const conversationSelection = useMemo(
    () =>
      conversation
        ? { serverId: conversation.serverId, workspaceId: conversation.workspaceId }
        : null,
    [conversation],
  );
  const selection = conversationSelection ?? (visible.ready ? visible.selection : null);
  const workspaceKey = selection ? buildWorkspaceTabPersistenceKey(selection) : null;
  const layout = useWorkspaceLayoutStore((state) =>
    workspaceKey ? state.layoutByWorkspace[workspaceKey] : undefined,
  );
  const tab = useMemo(() => {
    if (!layout) return null;
    const id = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId;
    return collectAllTabs(layout.root).find((item) => item.tabId === id) ?? null;
  }, [layout]);
  const target = useMemo<BottomComposerTarget | null>(() => {
    if (!engaged) return null;
    if (conversation) {
      const agentTab = layout ? findComposerAgentTab(layout, conversation.agentId) : null;
      return {
        kind: "agent",
        tabId: agentTab?.tabId ?? buildConversationTabId(conversation),
        agentId: conversation.agentId,
      };
    }
    return resolveBottomComposerTarget(layout);
  }, [engaged, conversation, layout]);
  // The target's own tab carries the commands; a conversation agent without an upper tab has
  // none, and the dock falls back to the conversation itself.
  const commandTab = useMemo(() => {
    if (!target) return null;
    if (target.kind === "draft") return tab;
    if (target.kind === "terminal") return tab?.tabId === target.tabId ? tab : null;
    if (tab?.target.kind === "agent" && tab.target.agentId === target.agentId) return tab;
    return layout ? findComposerAgentTab(layout, target.agentId) : null;
  }, [layout, tab, target]);
  const targetKey = target ? resolveComposerTargetKey(target) : null;
  const hasFocusedTarget = Boolean(selection && workspaceKey && target && targetKey);
  const targetAgentServerId =
    hasFocusedTarget && target?.kind === "agent" && selection ? selection.serverId : null;
  const targetAgentId = hasFocusedTarget && target?.kind === "agent" ? target.agentId : null;
  const targetAgentEditable = useSessionStore((state) => {
    if (!targetAgentServerId || !targetAgentId) return false;
    const value =
      state.sessions[targetAgentServerId]?.agents?.get(targetAgentId) ??
      state.sessions[targetAgentServerId]?.agentDetails?.get(targetAgentId);
    return value !== undefined && !value.archivedAt;
  });
  const hasEditableTarget =
    newWorkspace !== null ||
    (hasFocusedTarget && target !== null && (target.kind !== "agent" || targetAgentEditable));
  const isRoutePending =
    conversation === null && newWorkspace === null && visible.selection !== null && !visible.ready;
  const isConfirmedNoTarget = newWorkspace === null && !hasFocusedTarget && !isRoutePending;

  // One line per transition: on the device this is the only record of the tree surviving a suspend.
  useEffect(() => {
    dualLog(`bottom tree engaged=${engaged}`);
  }, [engaged]);
  const moreSubpage = useConsoleTabStore((state) => state.moreSubpage);
  const urlPrompt = useConsoleTabStore((state) => state.urlPrompt);
  // THOR(browser) GATE-G: the address page has its own field, so an empty dock under it only pushes
  // that field further from the keyboard. Hiding the dock puts the field directly above the
  // keyboard, where this screen's own input frame sits while typing.
  const pageHidesDock = pageHidesDockFor(moreSubpage, urlPrompt);
  const imeInset = useBottomImeInset();
  // UX-v2 card R-02: a "more" subpage gives the whole screen to its content, so the dock is not
  // rendered at all; X brings it back on demand, and the keyboard closing puts it away again.
  const [dockRevealed, setDockRevealed] = useState(false);
  // Entering a page always starts without the dock; losing the editable target also puts it away.
  useEffect(() => {
    setDockRevealed(false);
  }, [moreSubpage, urlPrompt, hasEditableTarget]);
  // While the dock is unmounted nothing registers with `bottomSurfaceFocus`, so X's "focus input"
  // would do nothing. This side takes that slot only when an editable target exists and brings the
  // dock back; once it mounts, the composer's own registration replaces this one and focuses it.
  useEffect(() => {
    if (!engaged || !pageHidesDock || dockRevealed || !hasEditableTarget) return;
    return bottomSurfaceFocus.register(() => setDockRevealed(true));
  }, [engaged, pageHidesDock, dockRevealed, hasEditableTarget]);
  // Child effects run before this one, so the composer that just mounted has already registered.
  useEffect(() => {
    if (!dockRevealed) return;
    focusBottomEditor();
  }, [dockRevealed]);
  // B on a shown dock closes the keyboard; the dock goes with it, and the page stays open.
  const keyboardWasUp = useRef(false);
  useEffect(() => {
    if (!dockRevealed) {
      keyboardWasUp.current = false;
      return;
    }
    if (imeInset > 0) {
      keyboardWasUp.current = true;
      return;
    }
    if (keyboardWasUp.current) setDockRevealed(false);
  }, [dockRevealed, imeInset]);
  if (!engaged) return null;
  const compact = surface ? surface.widthDp < 600 : true;
  const dockVisible = !pageHidesDock || (dockRevealed && hasEditableTarget);
  let content =
    selection && workspaceKey && target && targetKey ? (
      <WorkspaceComposerEditingSessionsProvider workspaceKey={workspaceKey}>
        <ComposerEditingScope tabId={target.tabId} targetKey={targetKey}>
          <FocusedDock
            key={`${workspaceKey}:${target.tabId}:${targetKey}`}
            onFullscreenChange={setFullscreen}
            selection={selection}
            workspaceKey={workspaceKey}
            commandTab={commandTab}
            target={target}
            compact={compact}
            surfaceHeight={surface?.heightDp}
          />
        </ComposerEditingScope>
      </WorkspaceComposerEditingSessionsProvider>
    ) : (
      <EmptyDock
        serverId={selection?.serverId ?? ""}
        workspaceId={selection?.workspaceId}
        compact={compact}
        hintEnabled={isConfirmedNoTarget && !pageHidesDock}
        confirmedNoTarget={isConfirmedNoTarget}
        pageHidesDock={pageHidesDock}
        hasSelection={visible.selection !== null}
        ready={visible.ready}
      />
    );
  if (newWorkspace) {
    content = (
      <NewWorkspaceComposer
        key={newWorkspace.draftId}
        entry={newWorkspace}
        onFullscreenChange={setFullscreen}
        compact={compact}
        surfaceHeight={surface?.heightDp}
      />
    );
  }
  // UX-v2 card S-12: the input area is a stop of the lower screen's cursor. Its own root scope
  // draws the ring here, because this dock sits below the console's content scope; A raises the
  // keyboard exactly as X does, and on a conversation page the dock is where the cursor starts.
  const composerFocus = (
    <ThorFocusScope root style={composerFocusScopeStyle}>
      <ThorFocusTarget
        focusId={COMPOSER_FOCUS_ID}
        onActivate={focusComposer}
        radius={COMPOSER_FOCUS_RADIUS}
        initial={conversation !== null}
        // THOR(p2-30): on a tab page the dock is not a cursor stop. The cross moved into the input
        // box when someone walked down a list, which reads as the ring leaving the page: X focuses
        // the editor, and a conversation page still starts on it.
        enabled={conversation !== null || newWorkspace !== null}
      >
        {content}
      </ThorFocusTarget>
    </ThorFocusScope>
  );

  return (
    <BottomKeyboardShiftProvider>
      <ComposerDock
        fullscreen={fullscreen}
        compactLayout={surface ? surface.widthDp < 600 : true}
        // THOR(ux-v2) R1-07: the input area's frame sits 8dp above the bottom edge, not the
        // upstream 16dp, so every page gains 8dp of content.
        bottomSpacing={THOR_BOTTOM.dockBottomSpacing}
        // THOR(ux-v2 R2-01): measurements are per surface, so the dock is told which one it is in.
        surfaceGeneration={surface?.generation}
        // THOR(ux-v2 R2-01): this window is 468dp tall and its keyboard covers 261dp of it. Keeping
        // that reserve after the keyboard closes caps the composer's slot below the composer itself
        // and the dock slides off the bottom edge, so the reserve goes with the keyboard.
        retainKeyboardReserve={false}
        // THOR(terminal-composer): the terminal's key bar plus line editor are fixed-height and
        // have no conversation above to keep room for; 60% of the capacity clips them off-screen.
        // THOR(ux-v2 R2-01): the same holds for every lower-screen composer — this dock's height is
        // its own, and a capacity derived from a keyboard that has since closed must not cap it
        // below that height. The slot's real height is still just the composer.
        capacityFraction={1}
      >
        <ConsoleShell />
        {dockVisible ? composerFocus : null}
      </ComposerDock>
    </BottomKeyboardShiftProvider>
  );
}

function DisabledComposer({
  serverId,
  workspaceId,
  compact,
  textSource,
}: {
  serverId: string;
  workspaceId?: string;
  compact: boolean;
  /** Text the read-only surface shows. There is no editor here, so this is the whole content. */
  textSource?: ComposerTextSource;
}) {
  return (
    <View pointerEvents="none" testID="bottom-composer-disabled">
      <Composer
        agentId=""
        serverId={serverId}
        workspaceId={workspaceId}
        isPaneFocused={false}
        isBottomSurface
        isCompactLayout={compact}
        readOnly
        placeholder=""
        cwd=""
        textSource={textSource ?? emptyText}
        textReplacement={emptyReplacement}
        attachments={emptyAttachments}
        onChangeText={noop}
        onChangeAttachments={noop}
        clearDraft={noop}
      />
    </View>
  );
}

/**
 * UX-v2 card R-02: the five "more" subpages are read-and-act pages with nothing to type into, and
 * the dock cost them the bottom strip they scroll in. They are the pages `more-tab.tsx` draws
 * itself; "search" and "settings" leave this screen and are never one of them.
 */
const SUBPAGES_WITHOUT_DOCK: ReadonlySet<ConsoleMoreSubpage> = new Set([
  "files",
  "git",
  "hosts",
  "history",
  "schedules",
]);

export function subpageHidesDock(subpage: ConsoleMoreSubpage | null): boolean {
  return subpage !== null && SUBPAGES_WITHOUT_DOCK.has(subpage);
}

/**
 * GATE-G: the same rule for the pages that are not "more" subpages — the address prompt types into a
 * field of its own, so the dock is not drawn behind the keyboard it raises.
 */
function pageHidesDockFor(subpage: ConsoleMoreSubpage | null, urlPrompt: boolean): boolean {
  return subpageHidesDock(subpage) || urlPrompt === true;
}

interface NoTargetHintFields {
  enabled: boolean;
  confirmedNoTarget: boolean;
  pageHidesDock: boolean;
  hasSelection: boolean;
  ready: boolean;
  reduceMotion: boolean;
}

function formatNoTargetHintFields(fields: NoTargetHintFields): string {
  return (
    `enabled=${fields.enabled} confirmedNoTarget=${fields.confirmedNoTarget} ` +
    `pageHidesDock=${fields.pageHidesDock} hasSelection=${fields.hasSelection} ` +
    `ready=${fields.ready} reduceMotion=${fields.reduceMotion}`
  );
}

/**
 * The composer with no recipient to reply to (UX-v2 card T-03).
 *
 * It used to be the same read-only composer with an empty text: a dotted box with nothing in it,
 * 30dp taller than the agent state because the read-only text held the text row's floor while the
 * empty editable one collapsed. It now says what is missing, in the same read-only surface. So it
 * is the same structure as the agent state, at the same height, and still not typeable.
 */
function EmptyDock({
  serverId,
  workspaceId,
  compact,
  hintEnabled,
  confirmedNoTarget,
  pageHidesDock,
  hasSelection,
  ready,
}: {
  serverId: string;
  workspaceId?: string;
  compact: boolean;
  hintEnabled: boolean;
  confirmedNoTarget: boolean;
  pageHidesDock: boolean;
  hasSelection: boolean;
  ready: boolean;
}) {
  const { t } = useTranslation();
  const label = t("composer.bottom.noTarget");
  const textSource = useMemo<ComposerTextSource>(
    () => ({ getSnapshot: () => label, subscribe: () => noop }),
    [label],
  );
  const reduceMotion = useReducedMotion();
  const [shakeNonce, setShakeNonce] = useState(0);
  const activeNonce = hintEnabled ? shakeNonce : 0;
  const animatedStyle = useRowShakeStyle({ shakeNonce: activeNonce, reduceMotion });
  const isShaking = activeNonce > 0 && !reduceMotion;
  const hintFields = formatNoTargetHintFields({
    enabled: hintEnabled,
    confirmedNoTarget,
    pageHidesDock,
    hasSelection,
    ready,
    reduceMotion,
  });
  const hintFieldsRef = useRef(hintFields);
  hintFieldsRef.current = hintFields;

  useEffect(() => {
    dualLog(`no-target hint state ${hintFields}`);
  }, [hintFields]);

  useEffect(() => {
    if (!hintEnabled || reduceMotion) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };
    const unsubscribe = subscribeBottomNoTargetHint(() => {
      dualLog(`no-target hint received ${hintFieldsRef.current} played=true`);
      clearTimer();
      setShakeNonce((current) => current + 1);
      timer = setTimeout(() => {
        timer = null;
        setShakeNonce(0);
      }, SHAKE_DURATION_MS);
    });
    return () => {
      unsubscribe();
      clearTimer();
      setShakeNonce(0);
    };
  }, [hintEnabled, reduceMotion]);

  return (
    <Animated.View
      style={animatedStyle}
      testID="bottom-composer-no-target"
      dataSet={isShaking ? SHAKE_DATASET : IDLE_DATASET}
    >
      <DisabledComposer
        serverId={serverId}
        workspaceId={workspaceId}
        compact={compact}
        textSource={textSource}
      />
    </Animated.View>
  );
}

function FocusedDock({
  selection,
  workspaceKey,
  commandTab,
  target,
  compact,
  surfaceHeight,
  onFullscreenChange,
}: {
  onFullscreenChange: (fullscreen: boolean) => void;
  selection: { serverId: string; workspaceId: string };
  workspaceKey: string;
  commandTab: WorkspaceTab | null;
  target: BottomComposerTarget;
  compact: boolean;
  surfaceHeight?: number;
}) {
  const session = useComposerEditingSession("chat");
  const fullscreen = useComposerFullscreen(session);
  useEffect(() => {
    onFullscreenChange(fullscreen);
    return () => onFullscreenChange(false);
  }, [fullscreen, onFullscreenChange]);
  const pane = useMemo<PaneContextValue>(() => {
    const store = useWorkspaceLayoutStore.getState();
    const open = (next: WorkspaceTab["target"]) => {
      store.openTab({ workspaceKey, target: next, intent: "reveal" });
    };
    // Without an upper tab the conversation's agent is still the target commands would address.
    const targetTabId = commandTab?.tabId ?? target.tabId;
    const fallbackTarget = resolveFallbackTabTarget(target);
    const tabTarget = commandTab?.target ?? fallbackTarget;
    return {
      ...selection,
      host: "main",
      tabId: targetTabId,
      target: tabTarget,
      state: commandTab?.state,
      openTab: open,
      openPreferredTarget: open,
      closeCurrentTab: () => store.closeTab(workspaceKey, targetTabId),
      retargetCurrentTab: (next) => {
        if (commandTab) store.replaceTab(workspaceKey, commandTab.tabId, next);
        else store.openTab({ workspaceKey, target: next, intent: "new" });
      },
      setCurrentTabState: (state) => store.setTabState(workspaceKey, targetTabId, state),
      openFileInWorkspace: ({ location }) => open({ kind: "file", ...location }),
      // THOR(ux-v2 F-01): no import sheet on the lower surface. A noop here rendered the "import
      // session" pill, which pushed the draft composer off-screen and did nothing when pressed.
      openImportSheet: undefined,
    };
  }, [selection, target, commandTab, workspaceKey]);
  let composer: ReactNode;
  if (target.kind === "draft") {
    composer = (
      <DraftForDock
        target={target}
        selection={selection}
        session={session}
        compact={compact}
        surfaceHeight={surfaceHeight}
      />
    );
  } else if (target.kind === "terminal") {
    composer = <TerminalComposer serverId={selection.serverId} terminalId={target.terminalId} />;
  } else {
    composer = (
      <AgentComposer
        key={`${selection.serverId}:${target.agentId}`}
        serverId={selection.serverId}
        workspaceId={selection.workspaceId}
        agentId={target.agentId}
        tabId={target.tabId}
        session={session}
        compact={compact}
        surfaceHeight={surfaceHeight}
      />
    );
  }
  return <PaneProvider value={pane}>{composer}</PaneProvider>;
}

function resolveFallbackTabTarget(target: BottomComposerTarget): WorkspaceTab["target"] {
  if (target.kind === "draft") return target.target;
  if (target.kind === "terminal") return { kind: "terminal", terminalId: target.terminalId };
  return { kind: "agent", agentId: target.agentId };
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
  const { railHeight, reportTrackContentHeight } = useTrackRail();
  const railHidden = useTrackRailHidden();
  return (
    <View style={styles.composerGroup}>
      {railHidden ? null : (
        <View style={[styles.trackRail, { height: railHeight }]} testID="track-rail">
          <ComposerTrackBar onContentLayout={reportTrackContentHeight}>
            {feedbackContent}
          </ComposerTrackBar>
        </View>
      )}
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
  const collapsed = useTypingRailCollapsed();
  const railHidden = useTrackRailHidden();
  const cardShowing = useRequestCardShowing();
  const { onSendStart, feedbackContent } = useFeedback(serverId, tabId, agentId, compact);
  const { railHeight, reportTrackContentHeight } = useTrackRail();
  const recipientName = agent?.title || t("agentList.fallbackTitle");
  if (!agent || agent.archivedAt)
    return <DisabledComposer serverId={serverId} workspaceId={workspaceId} compact={compact} />;
  return (
    <View style={styles.composerGroup}>
      {collapsed || railHidden || cardShowing ? null : (
        <View style={[styles.trackRail, { height: railHeight }]} testID="track-rail">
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
            onTrackContentLayout={reportTrackContentHeight}
          />
        </View>
      )}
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
        placeholder={t("composer.bottom.reply", { agent: truncateReplyTitle(recipientName) })}
        singleLine={cardShowing}
        // UX-v2 card R-01: untouched, the dock rests as one line.
        collapseWhenIdle
      />
    </View>
  );
}

/**
 * THOR(bottom-keyboard): on the lower screen the keyboard (261.5 dp) plus the docked composer leave
 * the conversation page an 86 dp strip; the rail alone is 48 dp of it. The design already collapses
 * the composer's other entries while typing ("键盘弹起时整个输入框保留，其他入口收起"), so the rail
 * steps aside until the keyboard closes and the transcript keeps the strip. Other tabs keep it.
 */
function useTypingRailCollapsed(): boolean {
  const ime = useBottomImeInset();
  const conversationOpen = useConsoleTabStore((state) => state.conversation !== null);
  return ime > 0 && conversationOpen;
}

/**
 * UX-v2 card R1-11: the rail's change-stat pill duplicates what the Git subpage lists itself
 * ("+31 −2" beside the same files), and it costs the list a row and a half. The rail is gone on
 * that page and every other page keeps it.
 */
function useTrackRailHidden(): boolean {
  return useConsoleTabStore(
    (state) =>
      state.conversation === null && state.activeTab === "more" && state.moreSubpage === "git",
  );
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
