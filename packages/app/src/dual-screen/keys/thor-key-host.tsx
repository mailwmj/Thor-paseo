import { useEffect, useMemo, useRef } from "react";
import { Keyboard } from "react-native";
import { dispatchTopOverlayKeyDown, type KeyboardInputEvent } from "@/keyboard";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { revealWorkspaceTab } from "@/workspace-tabs/navigation";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";
import {
  getRelativeSidebarShortcutTarget,
  type SidebarShortcutWorkspaceTarget,
} from "@/utils/sidebar-shortcuts";
import { cancelBottomEditorFocusRetry, focusBottomEditor } from "../composer/editor-focus";
import { dualLog } from "../dual-screen-connection";
import { approvalKeyActions } from "../console/approval/approval-key-actions";
import { browserHistoryGoBack } from "../console/browser-history";
import { useConsoleTabStore } from "../console/console-tab-store";
import { startNewAgentFromConsole } from "../console/open-new-agent-draft";
import { nextConsoleReminder, readConsoleReminders } from "../console/reminders-model";
import { openBottomConversation } from "../console/conversation/open-conversation";
import { openConversationOnTop } from "../console/conversation/open-on-top";
import { useConsoleWorkspacesModel } from "../console/workspaces-model";
import { thorFocus } from "../focus/focus-store";
import { subscribeGamepadKey } from "../native";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { applyThorKeyIntent, type ThorKeyHandlers } from "./apply-intent";
import { createAHold } from "./a-long-press";
import { resolveThorKeyIntent } from "./key-table";
import { readTerminalTarget, readThorKeyContext } from "./press-context";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { createYHold } from "./y-long-press";
import { openThorRowMenu } from "../console/row-menu";
import { startSpeechSession, stopSpeechSession } from "../speech/speech-session";
import { topTabHistory, firstLiveTopTabEntry, type TopTabEntry } from "./top-tab-history";
import { stepTopTab } from "./top-tab-step";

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
  // The lower "projects" tab's order, flattened: L1/R1 walk exactly what that list shows.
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
        stepTopTab(delta);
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
      bottomTab: (tab) => {
        // The same entry the tab bar's segment press runs, so a pad switch and a touch switch clear
        // the subpage and the conversation page identically (P2-30).
        useConsoleTabStore.getState().setActiveTab(tab);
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
      sendToTop: (source) => {
        if (source === "focused-row") {
          thorFocus.openOnTop();
          return;
        }
        // The page's own button runs the same action, so the lower screen ends the same way either
        // way (P2-33).
        const conversation = useConsoleTabStore.getState().conversation;
        if (!conversation) return;
        openConversationOnTop(conversation);
      },
      reminder: (delta) => {
        // The list the input page draws is the list the triggers walk, read now: stepping from the
        // page's own conversation is what makes two presses in a row land on two agents (P2-33).
        const open = useConsoleTabStore.getState().conversation;
        const next = nextConsoleReminder({
          reminders: readConsoleReminders(),
          current: open ? { serverId: open.serverId, agentId: open.agentId } : null,
          delta,
        });
        if (!next) return;
        openBottomConversation({
          serverId: next.serverId,
          agentId: next.agentId,
          workspaceId: next.workspaceId,
        });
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
      browserBack: () => {
        // THOR(browser): B inside a browser tab is the page's own Back until it has no history left
        // (P2-15); the tab itself stays open, which is what makes it a layer, not a closure.
        browserHistoryGoBack();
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

    // THOR(speech) P2-16: the hold is push-to-talk. P2-33 moved it from X to Y, with the rest of
    // what X meant. It is created with the subscriber, so a pressed Y cannot outlive the host that
    // tracks it.
    const pressHold = createYHold({
      speech: { start: startSpeechSession, stop: stopSpeechSession },
      readContext: readThorKeyContext,
    });
    // THOR(ux-11 C): A's hold is the focused row's menu. Same lifetime, same reader: the row that
    // answers is whichever one the cursor is on when the hold fires, not when the press went down.
    const rowHold = createAHold({
      openFocusedRowMenu: () => openThorRowMenu(thorFocus.getSnapshot().focusedId),
      readContext: readThorKeyContext,
    });

    // THOR(p2-30): a held hat direction repeats as a fresh DOWN with `repeatCount` 0 — native
    // makes the repeat itself, so the platform's count says nothing about it. The line that says
    // something new is the one that differs from the one before it; a press after a release is a
    // different line again, because the release was logged in between.
    let lastKeyLog = "";
    const unsubscribe = subscribeGamepadKey((event) => {
      // THOR(p2-30): the boundary between the two halves of a press. Native logs what it routed;
      // this line is the only evidence that the press reached JS, and without it a dead key is
      // indistinguishable from a press the table decided to do nothing with.
      const line = `key ${event.keyName} ${event.action} window=${event.window} device=${event.deviceName}`;
      if (event.repeatCount === 0 && line !== lastKeyLog) {
        lastKeyLog = line;
        dualLog(line);
      }
      // THOR(speech) P2-16: a held Y talks into the lower screen's input, a tap stays the table's
      // focus-input. The hold owns the press from its first repeat onwards, so the editor never gets
      // focused by a press that ends up talking.
      const decision = pressHold.handle(event);
      if (decision.kind === "consume") return;
      // THOR(ux-11 C): a held A opens the menu of the row the cursor is on; a tap is still the
      // table's `focus-activate`. Both detectors pass every key that is not theirs.
      const rowDecision = rowHold.handle(event);
      if (rowDecision.kind === "consume") return;
      const isTap = decision.kind === "tap" || rowDecision.kind === "tap";
      const keyEvent = isTap ? { ...event, action: "down" as const, repeatCount: 0 } : event;
      const intent = resolveThorKeyIntent({ ...keyEvent, ...readThorKeyContext() });
      if (!intent) return;
      applyThorKeyIntent(intent, handlers);
    });
    return () => {
      pressHold.dispose();
      rowHold.dispose();
      unsubscribe();
    };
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

/** A stable identity for that terminal, so a change is visible as one string or null. */
function readTerminalTargetKey(): string | null {
  const target = readTerminalTarget();
  return target ? JSON.stringify([target.serverId, target.terminalId]) : null;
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
