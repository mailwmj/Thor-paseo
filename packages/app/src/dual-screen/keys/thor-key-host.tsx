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
import { createAHold } from "./a-long-press";
import { resolveThorKeyIntent } from "./key-table";
import { readTerminalTarget, readThorKeyContext } from "./press-context";
import { terminalPassThroughMode } from "./terminal-pass-through-mode";
import { createYHold } from "./y-long-press";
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

    // THOR(speech) P2-16: the hold is push-to-talk. P2-33 moved it from X to Y, with the rest of
    // what X meant. It is created with the subscriber, so a pressed Y cannot outlive the host that
    // tracks it.
    const pressHold = createYHold({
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
