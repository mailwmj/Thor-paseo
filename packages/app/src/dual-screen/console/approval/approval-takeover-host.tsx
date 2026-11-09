import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { View } from "react-native";
import { useApprovalPreemption } from "../../overlays/approval-preemption";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { useSessionStore } from "@/stores/session-store";
import type { ActiveWorkspaceSelection } from "@/stores/last-workspace-selection";
import type { WorkspaceTabTarget } from "@/workspace-tabs/model";
import { buildWorkspaceTabPersistenceKey } from "@/workspace-tabs/model";
import {
  collectAllTabs,
  findPaneById,
  useWorkspaceLayoutStore,
} from "@/stores/workspace-layout-store";
import { navigateToWorkspace } from "@/stores/navigation-active-workspace-store";
import { navigateToAgent } from "@/utils/navigate-to-agent";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { usePermissionRequestController } from "@/agent-stream/permission-request-controller";
import { useVisibleWorkspace, visibleWorkspaceStore } from "../../shared/visible-workspace";
import { dualLog } from "../../dual-screen-connection";
import { useConsoleTabStore } from "../console-tab-store";
import { approvalItemsFromFields, selectApprovalFields } from "./approval-takeover-selector";
import { restoreApprovalTab } from "./approval-takeover-navigation";
import { ApprovalTakeoverCard } from "./approval-takeover-card";
import { ApprovalCardBoundary } from "./approval-card-boundary";
import { useBottomOwnsRequest } from "./use-bottom-owns-request";
import {
  applyApprovalTakeoverEffects,
  createApprovalTakeoverState,
  syncApprovalTakeover,
  type ApprovalQueueItem,
  type ApprovalTakeoverSyncInput,
} from "./approval-takeover-model";

interface TopFocusedTab {
  tabId: string | null;
  target: WorkspaceTabTarget | null;
  paneId: string | null;
}

const RESTORE_READY_TIMEOUT_MS = 10_000;

const NO_TOP_FOCUSED_TAB: TopFocusedTab = { tabId: null, target: null, paneId: null };

// THOR(diag): A8 覆盖层诊断，合并前删除。
const probeStyle = { position: "absolute" as const, left: 0, top: 0, width: 0, height: 0 };

/**
 * Bottom-screen approval takeover.
 *
 * THOR(approval-takeover): subscribes to the same `pendingPermissions` maps the upper timeline
 * reads, shows the current request on the bottom screen, and navigates the upper screen to its
 * agent. Both cards observe the request-scoped submission owner.
 */
export function ApprovalTakeoverHost({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const preempt = useApprovalPreemption();
  const fields = useSessionStore(useShallow(selectApprovalFields));
  const fallbackAgentTitle = t("agentList.fallbackTitle");
  const items = useMemo(
    () => approvalItemsFromFields(fields, fallbackAgentTitle),
    [fields, fallbackAgentTitle],
  );

  const visibleWorkspace = useVisibleWorkspace();
  const topFocusedTab = useTopFocusedTab(visibleWorkspace.selection);
  const userNavigationRevision = useApprovalTakeoverSelection(
    (state) => state.userNavigationRevision,
  );
  const bottomTab = useConsoleTabStore((state) => state.activeTab);
  const setBottomTab = useConsoleTabStore((state) => state.setActiveTab);

  const [restoreTimedOut, setRestoreTimedOut] = useState(false);
  // THOR(diag): A8 覆盖层诊断，合并前删除。
  const measureProbe = useCallback(() => {
    probeRef.current?.measureInWindow((x, y, w, h) => {
      dualLog(`approval host probe x=${x} y=${y} w=${w} h=${h}`);
    });
  }, []);
  const input = useMemo<ApprovalTakeoverSyncInput>(
    () => ({
      items,
      restoreTimedOut,
      userNavigationRevision,
      bottomTab,
      topSelection: visibleWorkspace.selection,
      topReady: visibleWorkspace.ready,
      topTarget: topFocusedTab.target,
      topTabId: topFocusedTab.tabId,
      topPaneId: topFocusedTab.paneId,
    }),
    [
      items,
      restoreTimedOut,
      userNavigationRevision,
      bottomTab,
      visibleWorkspace.selection,
      visibleWorkspace.ready,
      topFocusedTab.target,
      topFocusedTab.tabId,
      topFocusedTab.paneId,
    ],
  );

  const stateRef = useRef(createApprovalTakeoverState());
  // THOR(diag): A8 覆盖层诊断，合并前删除。
  const diagLast = useRef<string>("");
  const probeRef = useRef<View>(null);
  const [, invalidate] = useReducer((version: number) => version + 1, 0);
  const waitingForReady =
    stateRef.current.currentKey === null && stateRef.current.baseline !== null;

  useEffect(() => {
    if (!waitingForReady) {
      setRestoreTimedOut(false);
      return;
    }
    const timer = setTimeout(() => setRestoreTimedOut(true), RESTORE_READY_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [waitingForReady]);

  useEffect(() => {
    if (!active) return;
    // Re-read the stores in the same turn as restoration; the render snapshot can have been
    // superseded by a user navigation before this effect runs.
    const currentVisible = visibleWorkspaceStore.getSnapshot();
    const currentTab = selectTopFocusedTab(
      useWorkspaceLayoutStore.getState(),
      currentVisible.selection,
    );
    const currentInput = {
      ...input,
      userNavigationRevision: useApprovalTakeoverSelection.getState().userNavigationRevision,
      topSelection: currentVisible.selection,
      topReady: currentVisible.ready,
      topTarget: currentTab.target,
      topTabId: currentTab.tabId,
      topPaneId: currentTab.paneId,
    };
    const { state, effects } = syncApprovalTakeover(stateRef.current, currentInput);
    // THOR(diag): A8 覆盖层诊断，合并前删除。
    {
      const kinds = [...items.values()].map((entry) => entry.permission.request.kind).join("|");
      const signature = `${active}|${items.size}|${kinds}|${state.currentKey ?? "-"}|${state.queue.length}|${Object.keys(effects).join(",")}|${currentInput.bottomTab}|${String(currentInput.topReady)}`;
      if (diagLast.current !== signature) {
        diagLast.current = signature;
        dualLog(
          `approval sync active=${active} items=${items.size} kinds=${kinds || "-"} ` +
            `currentKey=${state.currentKey ?? "-"} queue=${state.queue.length} ` +
            `baseline=${state.baseline ? "yes" : "no"} ` +
            `effects=${Object.keys(effects).join(",") || "-"} ` +
            `bottomTab=${currentInput.bottomTab} topReady=${String(currentInput.topReady)} ` +
            `topSelection=${currentInput.topSelection ? `${currentInput.topSelection.serverId}/${currentInput.topSelection.workspaceId ?? "-"}` : "none"}`,
        );
      }
    }
    if (!stateRef.current.currentKey && state.currentKey) {
      preempt();
    }
    if (state !== stateRef.current) {
      stateRef.current = state;
      invalidate();
    }
    applyApprovalTakeoverEffects(effects, {
      navigateToAgent,
      navigateToWorkspace,
      setBottomTab,
      restoreTab: restoreApprovalTab,
    });
  }, [active, input, items, setBottomTab, preempt]);

  const state = stateRef.current;
  const currentItem = state.currentKey ? (items.get(state.currentKey) ?? null) : null;
  // THOR(diag): A8 覆盖层诊断，合并前删除。
  {
    const signature = `render|${active}|${items.size}|${state.currentKey ?? "-"}|${currentItem ? "item" : "no-item"}`;
    if (diagLast.current !== signature) {
      diagLast.current = signature;
      dualLog(
        `approval host render active=${active} items=${items.size} ` +
          `currentKey=${state.currentKey ?? "-"} currentItem=${currentItem ? "yes" : "no"} ` +
          `queue=${state.queue.length}`,
      );
    }
  }
  if (!active || !currentItem) return null;

  const position = state.queue.indexOf(currentItem.key) + 1;
  return (
    <>
      {/* THOR(diag): A8 覆盖层诊断，合并前删除。量出宿主所在容器的左上角。 */}
      <View ref={probeRef} collapsable={false} style={probeStyle} onLayout={measureProbe} />
      <ApprovalCardBoundary key={currentItem.key}>
        <CurrentApproval item={currentItem} position={position} total={state.queue.length} />
      </ApprovalCardBoundary>
    </>
  );
}

function CurrentApproval({
  item,
  position,
  total,
}: {
  item: ApprovalQueueItem;
  position: number;
  total: number;
}) {
  const client = useHostRuntimeClient(item.serverId);
  const controller = usePermissionRequestController({
    permission: item.permission,
    client,
    serverId: item.serverId,
    surface: "bottom",
  });
  // THOR(approval-takeover): the upper card turns read-only only after this card has committed.
  useBottomOwnsRequest(item.serverId, item.permission.key);
  return (
    <ApprovalTakeoverCard item={item} controller={controller} position={position} total={total} />
  );
}

function selectTopFocusedTab(
  state: ReturnType<typeof useWorkspaceLayoutStore.getState>,
  selection: ActiveWorkspaceSelection | null,
): TopFocusedTab {
  const workspaceKey = selection ? buildWorkspaceTabPersistenceKey(selection) : null;
  if (!workspaceKey) return NO_TOP_FOCUSED_TAB;
  const layout = state.layoutByWorkspace[workspaceKey];
  if (!layout) return NO_TOP_FOCUSED_TAB;
  const tabId = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId ?? null;
  if (!tabId) return NO_TOP_FOCUSED_TAB;
  const target = collectAllTabs(layout.root).find((tab) => tab.tabId === tabId)?.target ?? null;
  return target ? { tabId, target, paneId: layout.focusedPaneId } : NO_TOP_FOCUSED_TAB;
}

function useTopFocusedTab(selection: ActiveWorkspaceSelection | null): TopFocusedTab {
  return useWorkspaceLayoutStore(useShallow((state) => selectTopFocusedTab(state, selection)));
}
