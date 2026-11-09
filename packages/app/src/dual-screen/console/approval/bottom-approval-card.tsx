import { useEffect } from "react";
import { useHostRuntimeClient } from "@/runtime/host-runtime";
import { usePermissionRequestController } from "@/agent-stream/permission-request-controller";
import { ApprovalCardBoundary } from "./approval-card-boundary";
import { ApprovalTakeoverCard } from "./approval-takeover-card";
import { approvalKeyActions } from "./approval-key-actions";
import { resolveApprovalKeyResponse } from "./approval-key-response";
import { useBottomApprovalStore, type BottomApproval } from "./bottom-approval-store";
import { useBottomOwnsRequest } from "./use-bottom-owns-request";

/**
 * The request this page is showing, if any (F-02).
 *
 * The page reads it too: while a card is up the card is the page's whole body, so the message list
 * steps aside instead of competing with it for height.
 */
export function useApprovalCardFor(serverId: string, agentId: string): BottomApproval | null {
  return useBottomApprovalStore((state) =>
    state.current?.item.serverId === serverId && state.current.item.agentId === agentId
      ? state.current
      : null,
  );
}

/**
 * The approval card inside the conversation page of the agent it belongs to (P2-28).
 *
 * THOR(approval-takeover): the page renders this below its message list. The card only appears on
 * the page of the request the controller is currently on, so a queued request never shows next to
 * another agent's transcript.
 */
export function BottomApprovalCard({ serverId, agentId }: { serverId: string; agentId: string }) {
  const current = useApprovalCardFor(serverId, agentId);
  if (!current) {
    return null;
  }
  return (
    <ApprovalCardBoundary key={current.item.key}>
      <CurrentApproval card={current} />
    </ApprovalCardBoundary>
  );
}

function CurrentApproval({ card }: { card: BottomApproval }) {
  const { item, position, total } = card;
  const client = useHostRuntimeClient(item.serverId);
  const controller = usePermissionRequestController({
    permission: item.permission,
    client,
    serverId: item.serverId,
    surface: "bottom",
  });
  // THOR(approval-takeover): the upper card turns read-only only after this card has mounted.
  useBottomOwnsRequest(item.serverId, item.permission.key);
  // THOR(gamepad-keys): A allows and B denies through this card's own controller (P2-UX §4).
  useEffect(
    () =>
      approvalKeyActions.register((behavior) => {
        const response = resolveApprovalKeyResponse(item.permission.request, behavior);
        if (!response) return false;
        controller.respond(response);
        return true;
      }),
    [item.permission.request, controller],
  );
  return (
    <ApprovalTakeoverCard item={item} controller={controller} position={position} total={total} />
  );
}
