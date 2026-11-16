import { hasActiveOverlay } from "@/keyboard";
import { useSessionStore } from "@/stores/session-store";
import { useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import { resolveBottomComposerTarget } from "@/workspace-tabs/bottom-composer-target";
import type { TerminalSurfaceTarget } from "@/terminal/runtime/terminal-surface-input";
import { useBottomApprovalStore } from "../console/approval/bottom-approval-store";
import { browserHistoryCanGoBack } from "../console/browser-history";
import { useConsoleTabStore } from "../console/console-tab-store";
import { countConsoleReminders } from "../console/reminders-model";
import { useDualScreenStore } from "../dual-screen-store";
import { thorFocus } from "../focus/focus-store";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import type { ThorKeyContext } from "./key-table";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";

/**
 * THOR(gamepad-keys): what the lower screen (and the popovers over either screen) looks like at the
 * moment a gamepad input lands.
 *
 * Read at press time, never closed over a render, so a key or a stick held across a re-render still
 * sees the truth. Lives here rather than in one host because both gamepad hosts — the key table and
 * the right stick — have to answer the same questions about the same stores.
 */
export function readThorKeyContext(): ThorKeyContext {
  const tabs = useConsoleTabStore.getState();
  return {
    keyboardVisible: useDualScreenStore.getState().ime.bottomPx > 0,
    approvalVisible: useBottomApprovalStore.getState().current !== null,
    overlayVisible: hasActiveOverlay(),
    conversationOpen: tabs.conversation !== null,
    newWorkspaceOpen: Boolean(tabs.newWorkspace),
    moreSubpageOpen: tabs.moreSubpage !== null,
    bottomTab: tabs.activeTab,
    terminal: readTerminalTarget(),
    terminalPassThrough: terminalPassThroughMode.getEnabled(),
    focusGroup: thorFocus.getFocusedGroup(),
    focusedId: thorFocus.getSnapshot().focusedId,
    focusVisible: thorFocus.getSnapshot().visible,
    focusOpenOnTop: thorFocus.hasOpenOnTop(),
    focusTrapActive: thorFocus.hasTrap(),
    browserCanGoBack: browserHistoryCanGoBack(),
    // THOR(p2-33b review, p2-34b): counted when L1/R1 asks (moved from triggers so the frequent
    // queue step sits on shoulders), not when the context is built. The stick reads this context on
    // every reading of a held stick, and counting every session's agents for a question the scroll
    // never asks is what made that read cost more than it should.
    readReminderCount: () => countConsoleReminders(useSessionStore.getState().sessions),
  };
}

/**
 * The terminal the lower editor types into, or null. It is the upper screen's focused tab unless the
 * lower conversation page has taken the editor over, which is why the conversation page wins here
 * exactly as it does in `BottomComposerScreen`.
 */
export function readTerminalTarget(): TerminalSurfaceTarget | null {
  const visible = visibleWorkspaceStore.getSnapshot();
  if (!visible.ready || !visible.selection) return null;
  if (
    useConsoleTabStore.getState().conversation !== null ||
    Boolean(useConsoleTabStore.getState().newWorkspace)
  )
    return null;
  const workspaceKey = buildWorkspaceTabPersistenceKey(visible.selection);
  if (!workspaceKey) return null;
  const layout = useWorkspaceLayoutStore.getState().layoutByWorkspace[workspaceKey];
  const target = resolveBottomComposerTarget(layout);
  return target?.kind === "terminal"
    ? { serverId: visible.selection.serverId, terminalId: target.terminalId }
    : null;
}
