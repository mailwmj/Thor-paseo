import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type {
  AgentPermissionAction,
  AgentPermissionResponse,
} from "@getpaseo/protocol/agent-types";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";
import { clearQuestionFormDraft } from "@/components/question-form-card-draft-cache";

/**
 * The one submission path for a permission request.
 *
 * THOR(approval-takeover): dual-screen leaves this controller with a single owner (the bottom
 * takeover host). The upper screen's card is read-only, so the request never has two `useMutation`
 * instances that can both submit (`docs/thor/design/P2-reuse-map.md` §4.5).
 */
export interface PermissionRequestController {
  isResponding: boolean;
  isError: boolean;
  errorMessage: string | null;
  /** Localized error for the question card, which owns its own error/retry presentation. */
  responseError: string | null;
  respondingActionId: string | null;
  respond: (response: AgentPermissionResponse) => void;
  respondToAction: (action: AgentPermissionAction) => void;
}

const INERT_RESPOND = () => {};

export function createInertPermissionRequestController(): PermissionRequestController {
  return {
    isResponding: false,
    isError: false,
    errorMessage: null,
    responseError: null,
    respondingActionId: null,
    respond: INERT_RESPOND,
    respondToAction: INERT_RESPOND,
  };
}

interface PermissionRequestControllerInput {
  permission: PendingPermission;
  client: DaemonClient | null;
}

export function usePermissionRequestController({
  permission,
  client,
}: PermissionRequestControllerInput): PermissionRequestController {
  const { t } = useTranslation();
  const permissionMutation = useMutation({
    mutationFn: async (input: {
      agentId: string;
      requestId: string;
      response: AgentPermissionResponse;
    }) => {
      if (!client) {
        throw new Error(t("common.errors.daemonClientUnavailable"));
      }
      return client.respondToPermissionAndWait(
        input.agentId,
        input.requestId,
        input.response,
        15000,
      );
    },
  });
  const {
    reset: resetPermissionMutation,
    mutateAsync: respondToPermission,
    isPending: isResponding,
  } = permissionMutation;

  const [respondingActionId, setRespondingActionId] = useState<string | null>(null);
  // Covers a second click in the same tick, before React Query's `isPending` commits.
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    resetPermissionMutation();
    setRespondingActionId(null);
    isSubmittingRef.current = false;
  }, [permission.request.id, resetPermissionMutation]);

  const respond = useCallback(
    (response: AgentPermissionResponse) => {
      if (isSubmittingRef.current || isResponding) {
        return;
      }
      isSubmittingRef.current = true;
      respondToPermission({
        agentId: permission.agentId,
        requestId: permission.request.id,
        response,
      })
        // The request is resolved; the local answer draft is no longer needed.
        .then(() => clearQuestionFormDraft(permission.key))
        .catch((error: unknown) => {
          // Keep the request and its answers usable for a retry.
          isSubmittingRef.current = false;
          console.error("[permission-request-controller] Failed to respond:", error);
        });
    },
    [permission.agentId, permission.key, permission.request.id, respondToPermission, isResponding],
  );

  const respondToAction = useCallback(
    (action: AgentPermissionAction) => {
      if (isSubmittingRef.current || isResponding) {
        return;
      }
      setRespondingActionId(action.id);
      if (action.behavior === "allow") {
        respond({ behavior: "allow", selectedActionId: action.id });
        return;
      }
      respond({
        behavior: "deny",
        selectedActionId: action.id,
        message: "Denied by user",
      });
    },
    [respond, isResponding],
  );

  const responseFailed =
    permissionMutation.isError &&
    permissionMutation.variables?.agentId === permission.agentId &&
    permissionMutation.variables?.requestId === permission.request.id;

  return {
    isResponding,
    isError: permissionMutation.isError,
    errorMessage: permissionMutation.error?.message ?? null,
    responseError: responseFailed ? t("message.question.responseFailed") : null,
    respondingActionId,
    respond,
    respondToAction,
  };
}
