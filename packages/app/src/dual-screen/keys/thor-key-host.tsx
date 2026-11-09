import { useEffect, useMemo, useRef } from "react";
import { Keyboard } from "react-native";
import { dispatchTopOverlayKeyDown, hasActiveOverlay, type KeyboardInputEvent } from "@/keyboard";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { revealWorkspaceTab } from "@/workspace-tabs/navigation";
import {
  getRelativeSidebarShortcutTarget,
  type SidebarShortcutWorkspaceTarget,
} from "@/utils/sidebar-shortcuts";
import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import { approvalKeyActions } from "../console/approval/approval-key-actions";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import { useConsoleTabStore } from "../console/console-tab-store";
import { openNewAgentDraft } from "../console/open-new-agent-draft";
import { useConsoleWorkspacesModel } from "../console/workspaces-model";
import { useDualScreenStore } from "../dual-screen-store";
import { subscribeGamepadKey } from "../native";
import { sharedRootInstances } from "../shared/instances";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { applyThorKeyIntent, type ThorKeyHandlers } from "./apply-intent";
import { resolveThorKeyIntent, type ThorKeyContext } from "./key-table";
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
        const selection = readVisibleSelection();
        if (!selection) return;
        // The lower "+" and Start are the same action: open the draft tab, park the console on the
        // input surface (`ConsoleTabBar`'s `AddAgentButton` does exactly these two calls).
        openNewAgentDraft(selection);
        useConsoleTabStore.getState().setActiveTab("input");
      },
      focusInput: () => {
        bottomSurfaceFocus.focus();
      },
      backToInput: () => {
        useConsoleTabStore.getState().setActiveTab("input");
      },
      dismissKeyboard: () => {
        Keyboard.dismiss();
      },
      dismissOverlay: () => {
        dispatchTopOverlayKeyDown(ESCAPE_EVENT);
      },
      closeConversation: () => {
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
    };

    return subscribeGamepadKey((event) => {
      const intent = resolveThorKeyIntent({ ...event, ...readContext() });
      if (!intent) return;
      applyThorKeyIntent(intent, handlers);
    });
  }, []);

  useEffect(() => recordFocusedTopTab(), []);

  return null;
}

function readVisibleSelection(): SidebarShortcutWorkspaceTarget | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  return { serverId: visible.selection.serverId, workspaceId: visible.selection.workspaceId };
}

function readContext(): ThorKeyContext {
  const tabs = useConsoleTabStore.getState();
  return {
    keyboardVisible: useDualScreenStore.getState().ime.bottomPx > 0,
    approvalVisible: useBottomApprovalStore.getState().current !== null,
    overlayVisible: hasOverlay(),
    conversationOpen: tabs.conversation !== null,
    moreSubpageOpen: tabs.moreSubpage !== null,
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
