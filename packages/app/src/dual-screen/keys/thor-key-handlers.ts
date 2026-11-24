import { Keyboard } from "react-native";
import { dispatchTopOverlayKeyDown, type KeyboardInputEvent } from "@/keyboard";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";
import {
  getRelativeSidebarShortcutTarget,
  type SidebarShortcutWorkspaceTarget,
} from "@/utils/sidebar-shortcuts";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { revealWorkspaceTab } from "@/workspace-tabs/navigation";
import { cancelBottomEditorFocusRetry, focusBottomEditor } from "../composer/editor-focus";
import {
  countBottomNoTargetHintSubscribers,
  notifyBottomNoTargetHint,
} from "../composer/no-target-hint";
import { approvalKeyActions } from "../console/approval/approval-key-actions";
import { browserHistoryGoBack } from "../console/browser-history";
import { useConsoleTabStore } from "../console/console-tab-store";
import { openBottomConversation } from "../console/conversation/open-conversation";
import { openConversationOnTop } from "../console/conversation/open-on-top";
import { startNewAgentFromConsole } from "../console/open-new-agent-draft";
import { nextConsoleReminder, readConsoleReminders } from "../console/reminders-model";
import { dualLog } from "../dual-screen-connection";
import { thorFocus } from "../focus/focus-store";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import type { ThorKeyHandlers } from "./apply-intent";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { firstLiveTopTabEntry, topTabHistory } from "./top-tab-history";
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

/** THOR(p2-34b): the visible workspace, in the shape L2/R2's list is walked with (moved from L1/R1). */
export function readVisibleSelection(): SidebarShortcutWorkspaceTarget | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  return { serverId: visible.selection.serverId, workspaceId: visible.selection.workspaceId };
}

/**
 * THOR(p2-33b): the one table `applyThorKeyIntent` runs its intents through.
 *
 * Two hosts use it: the key host, for an intent a press resolved, and the stick host, for an intent
 * a flick named. Sharing the table is what keeps a flick and a key that steps the same bar from
 * drifting apart — both land on the same two handlers, and the whole intent is what reaches them.
 *
 * `readWorkspaceTargets` is the one entry that belongs to a host rather than to a command: it is the
 * list L2/R2 walk (THOR(p2-34b): swapped from L1/R1), which only the key host holds. A host that cannot step workspaces leaves it out,
 * and the intent that would have asked for one finds an empty list and does nothing.
 */
export function createThorKeyHandlers(
  readWorkspaceTargets?: () => SidebarShortcutWorkspaceTarget[],
): ThorKeyHandlers {
  return {
    topTab: (delta) => {
      stepTopTab(delta);
    },
    workspace: (delta) => {
      const selection = readVisibleSelection();
      const target = getRelativeSidebarShortcutTarget({
        targets: readWorkspaceTargets?.() ?? [],
        currentTarget: selection,
        delta,
      });
      if (!target) return;
      navigateToWorkspace({ serverId: target.serverId, workspaceId: target.workspaceId });
    },
    bottomTab: (tab, focusGroup) => {
      // The same entry the tab bar's segment press runs, so a pad switch and a touch switch clear
      // the subpage and the conversation page identically. D-pad switching additionally lands on
      // the new page's first stop after its retained panel registers.
      if (focusGroup) thorFocus.focusInitial(focusGroup);
      useConsoleTabStore.getState().setActiveTab(tab);
    },
    previousTopTab: () => {
      const candidates = topTabHistory.previousCandidates();
      const entry = firstLiveTopTabEntry(candidates, (candidate) => {
        const workspaceKey = buildWorkspaceTabPersistenceKey(candidate);
        return workspaceKey
          ? useWorkspaceLayoutStore.getState().getTabDestination(workspaceKey, candidate.tabId) !==
              null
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
      // The lower "+" and Start are the same entry (P2-UX §4): with an upper workspace it opens the
      // draft and parks the console on the input tab, without one it asks which workspace.
      startNewAgentFromConsole(visibleWorkspaceStore.getSnapshot().selection);
    },
    focusInput: () => {
      // THOR(smallfix-1): the first press of a cold session can be dropped by the IME while the
      // field is already focused; the editor's own entry point retries once for that.
      focusBottomEditor();
      dualLog(`no-target hint emit subscribers=${countBottomNoTargetHintSubscribers()}`);
      notifyBottomNoTargetHint();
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
      // THOR(p2-34b): the list the input page draws is the list L1/R1 walk (moved from triggers
      // because shoulders are easier to reach), read now: stepping from the page's own
      // conversation is what makes two presses in a row land on two agents (P2-33).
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
      // A dismiss is the user putting the keyboard away, so a retry an earlier Y armed must not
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
      const tabs = useConsoleTabStore.getState();
      if (tabs.newWorkspace) tabs.closeBottomNewWorkspace();
      else tabs.closeConversation();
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
}
