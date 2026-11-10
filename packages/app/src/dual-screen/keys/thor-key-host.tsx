import { useEffect, useMemo, useRef } from "react";
import { Keyboard } from "react-native";
import { dispatchTopOverlayKeyDown, hasActiveOverlay, type KeyboardInputEvent } from "@/keyboard";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import { revealWorkspaceTab } from "@/workspace-tabs/navigation";
import {
  terminalSurfaceInput,
  type TerminalSurfaceTarget,
} from "@/terminal/runtime/terminal-surface-input";
import {
  getRelativeSidebarShortcutTarget,
  type SidebarShortcutWorkspaceTarget,
} from "@/utils/sidebar-shortcuts";
import { cancelBottomEditorFocusRetry, focusBottomEditor } from "../composer/editor-focus";
import { dualLog } from "../dual-screen-connection";
import { approvalKeyActions } from "../console/approval/approval-key-actions";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import { useConsoleTabStore } from "../console/console-tab-store";
import { startNewAgentFromConsole } from "../console/open-new-agent-draft";
import { useConsoleWorkspacesModel } from "../console/workspaces-model";
import { useDualScreenStore } from "../dual-screen-store";
import { thorFocus } from "../focus/focus-store";
import { subscribeGamepadKey } from "../native";
import { sharedRootInstances } from "../shared/instances";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { applyThorKeyIntent, type ThorKeyHandlers } from "./apply-intent";
import { resolveThorKeyIntent, type ThorKeyContext } from "./key-table";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { topTabHistory, firstLiveTopTabEntry, type TopTabEntry } from "./top-tab-history";

/** The overlays' own close key: the registry already routes Escape to the topmost entry. */
const ESCAPE_EVENT: KeyboardInputEvent = {
  key: "Escape",
  code: "Escape",
  altKey: false,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  repeat: false,
  preventDefault: () => {},
  stopPropagation: () => {},
};

/**
 * THOR(gamepad-keys): the one subscriber for gamepad presses (P2-13).
 *
 * Native publishes presses from whichever screen has focus, so this lives in the upper root and
 * reaches the lower screen through its stores. Everything it needs at press time is read from the
 * stores rather than closed over a render, so a press during a re-render still sees the truth.
 */
export function ThorKeyHost() {
  // The lower "projects" tab's order, flattened: L2/R2 walk exactly what that list shows.
  const model = useConsoleWorkspacesModel();
  const workspaceTargets = useMemo<SidebarShortcutWorkspaceTarget[]>(
    () =>
      model.projects.flatMap((project) =>
        project.workspaces.map((item) => ({
          serverId: item.serverId,
          workspaceId: item.workspaceId,
        })),
      ),
    [model],
  );
  const workspaceTargetsRef = useRef(workspaceTargets);
  workspaceTargetsRef.current = workspaceTargets;

  useEffect(() => {
    const handlers: ThorKeyHandlers = {
      topTab: (delta) => {
        sharedRootInstances.dispatcher.dispatch({
          id: "workspace.tab.navigate-relative",
          scope: "workspace",
          delta,
        });
      },
      workspace: (delta) => {
        const selection = readVisibleSelection();
        const target = getRelativeSidebarShortcutTarget({
          targets: workspaceTargetsRef.current,
          currentTarget: selection,
          delta,
        });
        if (!target) return;
        navigateToWorkspace({ serverId: target.serverId, workspaceId: target.workspaceId });
      },
      previousTopTab: () => {
        const candidates = topTabHistory.previousCandidates();
        const entry = firstLiveTopTabEntry(candidates, (candidate) => {
          const workspaceKey = buildWorkspaceTabPersistenceKey(candidate);
          return workspaceKey
            ? useWorkspaceLayoutStore
                .getState()
                .getTabDestination(workspaceKey, candidate.tabId) !== null
            : false;
        });
        if (!entry) return;
        const workspaceKey = buildWorkspaceTabPersistenceKey(entry);
        if (!workspaceKey) return;
        const selection = readVisibleSelection();
        if (selection?.serverId !== entry.serverId || selection.workspaceId !== entry.workspaceId) {
          navigateToWorkspace({ serverId: entry.serverId, workspaceId: entry.workspaceId });
        }
        revealWorkspaceTab(workspaceKey, entry.tabId);
      },
      newAgent: () => {
        // The lower "+" and Start are the same entry (P2-UX §4): with an upper workspace it opens
        // the draft and parks the console on the input tab, without one it asks which workspace.
        startNewAgentFromConsole(visibleWorkspaceStore.getSnapshot().selection);
      },
      focusInput: () => {
        // THOR(smallfix-1): the first press of a cold session can be dropped by the IME while the
        // field is already focused; the editor's own entry point retries once for that.
        focusBottomEditor();
      },
      backToInput: () => {
        useConsoleTabStore.getState().setActiveTab("input");
      },
      dismissKeyboard: () => {
        // A dismiss is the user putting the keyboard away, so a retry an earlier X armed must not
        // bring it back.
        cancelBottomEditorFocusRetry();
        Keyboard.dismiss();
      },
      dismissOverlay: () => {
        dispatchTopOverlayKeyDown(ESCAPE_EVENT);
      },
      closeConversation: () => {
        // THOR(smallfix-1): the press that closes the lower page is also the moment that page
        // flashed black for one frame on the device. One line here is the timestamp a later log
        // needs to line it up with the snapshot lines `dual-screen-connection` already writes
        // (`mounted=`, `foreground=`) and with the IME inset changes.
        dualLog("conversation close from bottom back key");
        useConsoleTabStore.getState().closeConversation();
      },
      closeMoreSubpage: () => {
        useConsoleTabStore.getState().setMoreSubpage(null);
      },
      approvalAllow: () => {
        approvalKeyActions.respond("allow");
      },
      approvalDeny: () => {
        approvalKeyActions.respond("deny");
      },
      focusMove: (direction) => {
        thorFocus.move(direction);
      },
      focusActivate: () => {
        thorFocus.activate();
      },
      terminalKey: (target, input) => {
        terminalSurfaceInput.sendKey(target, input);
      },
      toggleTerminalPassThrough: () => {
        terminalPassThroughMode.toggle();
      },
    };

    return subscribeGamepadKey((event) => {
      const intent = resolveThorKeyIntent({ ...event, ...readContext() });
      if (!intent) return;
      applyThorKeyIntent(intent, handlers);
    });
  }, []);

  useEffect(() => recordFocusedTopTab(), []);
  useEffect(() => resetPassThroughWhenTerminalChanges(), []);

  return null;
}

function readVisibleSelection(): SidebarShortcutWorkspaceTarget | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  return { serverId: visible.selection.serverId, workspaceId: visible.selection.workspaceId };
}

/**
 * The terminal the lower editor types into, or null. It is the upper screen's focused tab unless the
 * lower conversation page has taken the editor over, which is why the conversation page wins here
 * exactly as it does in `BottomComposerScreen`.
 */
function readTerminalTarget(): TerminalSurfaceTarget | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  if (useConsoleTabStore.getState().conversation !== null) return null;
  const workspaceKey = buildWorkspaceTabPersistenceKey(visible.selection);
  if (!workspaceKey) return null;
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
  const target = resolveBottomComposerTarget(layout);
  return target?.kind === "terminal"
    ? { serverId: visible.selection.serverId, terminalId: target.terminalId }
    : null;
}

/** A stable identity for that terminal, so a change is visible as one string or null. */
function readTerminalTargetKey(): string | null {
  const target = readTerminalTarget();
  return target ? JSON.stringify([target.serverId, target.terminalId]) : null;
}

function readContext(): ThorKeyContext {
  const tabs = useConsoleTabStore.getState();
  return {
    keyboardVisible: useDualScreenStore.getState().ime.bottomPx > 0,
    approvalVisible: useBottomApprovalStore.getState().current !== null,
    overlayVisible: hasOverlay(),
    conversationOpen: tabs.conversation !== null,
    moreSubpageOpen: tabs.moreSubpage !== null,
    terminal: readTerminalTarget(),
    terminalPassThrough: terminalPassThroughMode.getEnabled(),
    focusVisible: thorFocus.getSnapshot().visible,
    focusTrapActive: thorFocus.hasTrap(),
  };
}

/** Escape reaches the overlay registry, so "an overlay is up" and "Escape closes it" agree. */
function hasOverlay(): boolean {
  return hasActiveOverlay();
}

function readFocusedTopTab(): TopTabEntry | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  const workspaceKey = buildWorkspaceTabPersistenceKey(visible.selection);
  if (!workspaceKey) return null;
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
  if (!layout) return null;
  const tabId = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId ?? null;
  if (!tabId) return null;
  return {
    serverId: visible.selection.serverId,
    workspaceId: visible.selection.workspaceId,
    tabId,
  };
}

/** Keeps Select's stack current: every upper tab the user lands on is a visited tab. */
function recordFocusedTopTab(): () => void {
  const sync = () => topTabHistory.visit(readFocusedTopTab());
  sync();
  const unsubscribeLayout = useWorkspaceLayoutStore.subscribe(sync);
  const unsubscribeVisible = visibleWorkspaceStore.subscribe(sync);
  return () => {
    unsubscribeLayout();
    unsubscribeVisible();
  };
}

/**
 * P2-UX §4: L3's switch belongs to one terminal. Arriving at another — or at none — starts from the
 * default (passing through), so a muted terminal never mutes the next one.
 */
function resetPassThroughWhenTerminalChanges(): () => void {
  let current = readTerminalTargetKey();
  const sync = () => {
    const next = readTerminalTargetKey();
    if (next === current) return;
    current = next;
    terminalPassThroughMode.reset();
  };
  const unsubscribeLayout = useWorkspaceLayoutStore.subscribe(sync);
  const unsubscribeVisible = visibleWorkspaceStore.subscribe(sync);
  const unsubscribeTabs = useConsoleTabStore.subscribe(sync);
  return () => {
    unsubscribeLayout();
    unsubscribeVisible();
    unsubscribeTabs();
  };
}
