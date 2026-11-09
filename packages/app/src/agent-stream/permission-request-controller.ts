import { useCallback, useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import type {
  AgentPermissionAction,
  AgentPermissionResponse,
} from "@getpaseo/protocol/agent-types";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import type { PendingPermission } from "@/types/shared";
import { useSessionStore } from "@/stores/session-store";
import { clearQuestionFormDraft } from "@/components/question-form-card-draft-cache";

export interface PermissionRequestController {
  isResponding: boolean;
  isError: boolean;
  errorMessage: string | null;
  responseError: string | null;
  respondingActionId: string | null;
  respond: (response: AgentPermissionResponse) => void;
  respondToAction: (action: AgentPermissionAction) => void;
}

interface ResponseState {
  isResponding: boolean;
  errorMessage: string | null;
  respondingActionId: string | null;
}
interface ResponseOwner {
  state: ResponseState;
  listeners: Set<() => void>;
}
const owners = new Map<string, ResponseOwner>();
const INITIAL: ResponseState = {
  isResponding: false,
  errorMessage: null,
  respondingActionId: null,
};

// THOR(approval-takeover): identity and submission state outlive either screen's card.
export function permissionIdentity(serverId: string, key: string): string {
  return JSON.stringify([serverId, key]);
}
export function clearPermissionResponse(serverId: string, key: string): void {
  owners.delete(permissionIdentity(serverId, key));
}
function getOwner(identity: string): ResponseOwner {
  let owner = owners.get(identity);
  if (!owner) {
    owner = { state: INITIAL, listeners: new Set() };
    owners.set(identity, owner);
  }
  return owner;
}
function update(owner: ResponseOwner, state: ResponseState) {
  owner.state = state;
  for (const listener of owner.listeners) listener();
}

interface PermissionRequestControllerInput {
  permission: PendingPermission;
  client: DaemonClient | null;
  serverId?: string;
}
export function usePermissionRequestController({
  permission,
  client,
  serverId = "",
}: PermissionRequestControllerInput): PermissionRequestController {
  const { t } = useTranslation();
  const identity = permissionIdentity(serverId, permission.key);
  const owner = getOwner(identity);
  const subscribe = useCallback(
    (listener: () => void) => {
      owner.listeners.add(listener);
      return () => {
        owner.listeners.delete(listener);
      };
    },
    [owner],
  );
  const getSnapshot = useCallback(() => owner.state, [owner]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const submit = useCallback(
    (response: AgentPermissionResponse, actionId: string | null) => {
      if (owner.state.isResponding) return;
      update(owner, { isResponding: true, errorMessage: null, respondingActionId: actionId });
      Promise.resolve()
        .then(() => {
          if (!client) throw new Error(t("common.errors.daemonClientUnavailable"));
          return client.respondToPermissionAndWait(
            permission.agentId,
            permission.request.id,
            response,
            15000,
          );
        })
        .then(() => {
          clearQuestionFormDraft(identity);
          // Stay locked until the pending request disappears from the session store.
          return undefined;
        })
        .catch((error: unknown) => {
          update(owner, {
            isResponding: false,
            respondingActionId: null,
            errorMessage: error instanceof Error ? error.message : String(error),
          });
          console.error("[permission-request-controller] Failed to respond:", error);
        });
    },
    [client, identity, owner, permission.agentId, permission.request.id, t],
  );
  const respond = useCallback(
    (response: AgentPermissionResponse) => submit(response, null),
    [submit],
  );
  const respondToAction = useCallback(
    (action: AgentPermissionAction) => {
      submit(
        action.behavior === "allow"
          ? { behavior: "allow", selectedActionId: action.id }
          : { behavior: "deny", selectedActionId: action.id, message: "Denied by user" },
        action.id,
      );
    },
    [submit],
  );
  return {
    ...state,
    isError: state.errorMessage !== null,
    responseError: state.errorMessage !== null ? t("message.question.responseFailed") : null,
    respond,
    respondToAction,
  };
}

// THOR(approval-takeover): discard completed and externally resolved request state.
useSessionStore.subscribe((state, previous) => {
  for (const [serverId, session] of Object.entries(previous.sessions)) {
    if (!session) continue;
    const pending = state.sessions[serverId]?.pendingPermissions;
    if (pending === session.pendingPermissions) continue;
    for (const key of session.pendingPermissions.keys()) {
      if (!pending?.has(key)) {
        clearPermissionResponse(serverId, key);
        clearQuestionFormDraft(permissionIdentity(serverId, key));
      }
    }
  }
});
