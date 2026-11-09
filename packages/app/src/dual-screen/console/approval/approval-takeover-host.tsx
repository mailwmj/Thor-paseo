import { useEffect, useMemo, useRef } from "react";
import { useApprovalPreemption } from "../../overlays/approval-preemption";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/shallow";
import { useSessionStore } from "@/stores/session-store";
import { useConsoleTabStore } from "../console-tab-store";
import { approvalItemsFromFields, selectApprovalFields } from "./approval-takeover-selector";
import { useBottomApprovalStore } from "./bottom-approval-store";
import {
  applyApprovalTakeoverEffects,
  createApprovalTakeoverState,
  syncApprovalTakeover,
  type ApprovalTakeoverState,
} from "./approval-takeover-model";

/**
 * Bottom-screen approval takeover.
 *
 * THOR(approval-takeover): subscribes to the same `pendingPermissions` maps the upper timeline
 * reads, closes the lower screen's overlays, and opens the requesting agent's conversation page,
 * which is where the card lives (`bottom-approval-card.tsx`). It renders nothing itself and never
 * touches the upper screen: no tab there moves, and its scroll position is left alone.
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
  const conversation = useConsoleTabStore((state) => state.conversation);
  const openConversation = useConsoleTabStore((state) => state.openConversation);
  const closeConversation = useConsoleTabStore((state) => state.closeConversation);
  const publish = useBottomApprovalStore((state) => state.publish);
  const stateRef = useRef<ApprovalTakeoverState>(createApprovalTakeoverState());

  useEffect(() => {
    if (!active) {
      stateRef.current = createApprovalTakeoverState();
      publish(null);
      return;
    }
    const previous = stateRef.current;
    const { state, effects, arrived } = syncApprovalTakeover(previous, { items, conversation });
    stateRef.current = state;

    const current = state.currentKey ? (items.get(state.currentKey) ?? null) : null;
    publish(
      current
        ? {
            item: current,
            position: state.queue.indexOf(current.key) + 1,
            total: state.queue.length,
          }
        : null,
    );
    // A request that takes the screen closes the overlays opened before it, then the page opens.
    // Every arrival counts, not only the one that becomes the current card: a second request
    // waiting behind an unanswered one must still close a sheet the user has just opened.
    if (current && (arrived || state.currentKey !== previous.currentKey)) preempt();
    applyApprovalTakeoverEffects(effects, { openConversation, closeConversation });
  }, [active, items, conversation, openConversation, closeConversation, preempt, publish]);

  return null;
}
