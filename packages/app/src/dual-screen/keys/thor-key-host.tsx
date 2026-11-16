import { useEffect, useMemo, useRef } from "react";
import { findPaneById, useWorkspaceLayoutStore } from "@/stores/workspace-layout-store";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import type { SidebarShortcutWorkspaceTarget } from "@/utils/sidebar-shortcuts";
import { dualLog } from "../dual-screen-connection";
import { useConsoleTabStore } from "../console/console-tab-store";
import { useConsoleWorkspacesModel } from "../console/workspaces-model";
import { thorFocus } from "../focus/focus-store";
import { subscribeGamepadKey } from "../native";
import { visibleWorkspaceStore } from "../shared/visible-workspace";
import { applyThorKeyIntent } from "./apply-intent";
import { createPadKeyRouter } from "./pad-key-router";
import { usePadBindingStore } from "./pad-binding-store";

import { readTerminalTarget, readThorKeyContext } from "./press-context";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { openThorRowMenu } from "../console/row-menu";
import {
  cancelSpeechSession,
  confirmSpeechSession,
  startSpeechSession,
  stopSpeechSession,
} from "../speech/speech-session";
import { runWithSpeechSource } from "../speech/speech-source";
import { topTabHistory, type TopTabEntry } from "./top-tab-history";
import { createThorKeyHandlers } from "./thor-key-handlers";

export { beginPadCapture } from "./pad-key-router";

/**
 * THOR(gamepad-keys): the one subscriber for gamepad presses (P2-13).
 *
 * Native publishes presses from whichever screen has focus, so this lives in the upper root and
 * reaches the lower screen through its stores. Everything it needs at press time is read from the
 * stores rather than closed over a render, so a press during a re-render still sees the truth.
 */
export function ThorKeyHost() {
  // THOR(p2-34b): the lower "projects" tab's order, flattened; L2/R2 walk that list (moved from L1/R1).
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
    // THOR(p2-33b): the table lives in `thor-key-handlers.ts` because the stick host runs the same
    // one — a flick and a key that steps a bar reach the same handler.
    const handlers = createThorKeyHandlers(() => workspaceTargetsRef.current);

    // THOR(pad-bindings): read settings at event time; capture and both holds share the native
    // subscription's lifetime so opening settings cannot leave a pending action behind.
    const router = createPadKeyRouter({
      readBindings: () => usePadBindingStore.getState().bindings,
      readHydrated: () => usePadBindingStore.getState().hydrated,
      onIntent: (intent) => applyThorKeyIntent(intent, handlers),
      openFocusedRowMenu: () => openThorRowMenu(thorFocus.getSnapshot().focusedId),
      speech: {
        start: () =>
          runWithSpeechSource("y", () =>
            startSpeechSession({ allowCurrentApproval: true, provisional: true }),
          ),
        confirm: confirmSpeechSession,
        cancel: cancelSpeechSession,
        stop: stopSpeechSession,
      },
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
      router.handle(event);
    });
    return () => {
      router.dispose();
      unsubscribe();
    };
  }, []);

  useEffect(() => recordFocusedTopTab(), []);
  useEffect(() => resetPassThroughWhenTerminalChanges(), []);

  return null;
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
