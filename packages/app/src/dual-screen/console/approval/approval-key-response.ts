import type {
  AgentPermissionRequest,
  AgentPermissionResponse,
} from "@getpaseo/protocol/agent-types";

/**
 * THOR(gamepad-keys): A allows and B denies on the lower screen's approval card (P2-UX §4).
 *
 * The card builds its buttons from the request's own actions and falls back to accept / reject when
 * the provider sends none; this mirrors that fallback, so a key press answers with the same action
 * the matching button would. A question form has no allow action to send — its answer comes from
 * the form — so A does nothing there, while B cancels the same way that card's own dismiss does.
 */
export function resolveApprovalKeyResponse(
  request: AgentPermissionRequest,
  behavior: "allow" | "deny",
): AgentPermissionResponse | null {
  const actions = request.actions ?? [];
  const action = actions.find((candidate) => candidate.behavior === behavior) ?? null;

  if (behavior === "allow") {
    if (action) return { behavior: "allow", selectedActionId: action.id };
    if (request.kind === "question") return null;
    return { behavior: "allow", selectedActionId: "accept" };
  }

  if (action) {
    return { behavior: "deny", selectedActionId: action.id, message: "Denied by user" };
  }
  if (request.kind === "question") {
    return { behavior: "deny", message: "Dismissed by user" };
  }
  return { behavior: "deny", selectedActionId: "reject", message: "Denied by user" };
}
