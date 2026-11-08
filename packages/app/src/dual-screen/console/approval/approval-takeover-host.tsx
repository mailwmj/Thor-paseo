import { useEffect, useMemo, useReducer, useRef } from "react";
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
import {
  permissionIdentity,
  usePermissionRequestController,
} from "@/agent-stream/permission-request-controller";
import { useVisibleWorkspace } from "../../shared/visible-workspace";
import { useConsoleTabStore } from "../console-tab-store";
import { approvalItemsFromFields, selectApprovalFields } from "./approval-takeover-selector";
import { ApprovalTakeoverCard } from "./approval-takeover-card";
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

const NO_TOP_FOCUSED_TAB: TopFocusedTab = { tabId: null, target: null, paneId: null };

/**
 * Bottom-screen approval takeover.
 *
 * THOR(approval-takeover): subscribes to the same `pendingPermissions` maps the upper timeline
 * reads, shows the current request on the bottom screen, and navigates the upper screen to its
 * agent. The card's single submission controller lives here; the upper card is read-only.
 */
export function ApprovalTakeoverHost() {
  const { t } = useTranslation();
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

  const input = useMemo<ApprovalTakeoverSyncInput>(
    () => ({
      items,
      userNavigationRevision,
      bottomTab,
      topSelection: visibleWorkspace.selection,
      topTarget: topFocusedTab.target,
      topTabId: topFocusedTab.tabId,
      topPaneId: topFocusedTab.paneId,
    }),
    [
      items,
      userNavigationRevision,
      bottomTab,
      visibleWorkspace.selection,
      topFocusedTab.target,
      topFocusedTab.tabId,
      topFocusedTab.paneId,
    ],
  );

  const stateRef = useRef(createApprovalTakeoverState());
  const [, invalidate] = useReducer((version: number) => version + 1, 0);

  useEffect(() => {
    const { state, effects } = syncApprovalTakeover(stateRef.current, input);
    if (state !== stateRef.current) {
      stateRef.current = state;
      invalidate();
    }
    const selected = state.currentKey ? input.items.get(state.currentKey) : null;
    useApprovalTakeoverSelection
      .getState()
      .setIdentity(
        selected ? permissionIdentity(selected.serverId, selected.permission.key) : null,
      );
    applyApprovalTakeoverEffects(effects, {
      navigateToAgent,
      navigateToWorkspace,
      setBottomTab,
      restoreTab: (selection, tabId, paneId) => {
        if (!tabId || !paneId) return;
        const workspaceKey = buildWorkspaceTabPersistenceKey(selection);
        if (!workspaceKey) return;
        const store = useWorkspaceLayoutStore.getState();
        const layout = store.layoutByWorkspace[workspaceKey];
        const pane = layout ? findPaneById(layout.root, paneId) : null;
        // Closed or moved tabs fall back to the workspace's current selection.
        if (pane?.tabIds.includes(tabId)) store.focusTab(workspaceKey, tabId);
      },
    });
  }, [input, setBottomTab]);

  useEffect(
    () => () => {
      useApprovalTakeoverSelection.getState().setIdentity(null);
    },
    [],
  );

  const state = stateRef.current;
  const currentItem = state.currentKey ? (items.get(state.currentKey) ?? null) : null;
  if (!currentItem) {
    return null;
  }

  const position = state.queue.indexOf(currentItem.key) + 1;
  return (
    <CurrentApproval
      key={currentItem.key}
      item={currentItem}
      position={position}
      total={state.queue.length}
    />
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
  });
  return (
    <ApprovalTakeoverCard item={item} controller={controller} position={position} total={total} />
  );
}

function useTopFocusedTab(selection: ActiveWorkspaceSelection | null): TopFocusedTab {
  const workspaceKey = selection ? buildWorkspaceTabPersistenceKey(selection) : null;
  return useWorkspaceLayoutStore(
    useShallow((state) => {
      if (!workspaceKey) return NO_TOP_FOCUSED_TAB;
      const layout = state.layoutByWorkspace[workspaceKey];
      if (!layout) return NO_TOP_FOCUSED_TAB;
      const tabId = findPaneById(layout.root, layout.focusedPaneId)?.focusedTabId ?? null;
      if (!tabId) return NO_TOP_FOCUSED_TAB;
      const target = collectAllTabs(layout.root).find((tab) => tab.tabId === tabId)?.target ?? null;
      return target ? { tabId, target, paneId: layout.focusedPaneId } : NO_TOP_FOCUSED_TAB;
    }),
  );
}
