import type { AgentAddress } from "@getpaseo/protocol/addresses";
import { useCallback } from "react";
import { useToast } from "@/contexts/toast-context";
import { useArchiveAgent } from "@/hooks/use-archive-agent";
import { useSessionStore } from "@/stores/session-store";
import { confirmDialog, type ConfirmDialogInput } from "@/utils/confirm-dialog";
import { toErrorMessage } from "@/utils/error-messages";
import { requestArchiveSubagent, type ResolveArchiveSubagentDialogInput } from "./archive-subagent";

export { resolveArchiveSubagentDialog, requestArchiveSubagent } from "./archive-subagent";
export type {
  ArchiveSubagentDeps,
  RequestArchiveSubagentInput,
  ResolveArchiveSubagentDialogInput,
} from "./archive-subagent";

type Confirm = (input: ConfirmDialogInput) => Promise<boolean>;

// THOR(bottom-overlays): the lower surface passes its own confirm; everything else keeps the
// native alert. The parameter is optional so no existing call site changes.
export function useArchiveSubagent(
  confirm: Confirm = confirmDialog,
): (address: AgentAddress) => void {
  const { archiveAgent } = useArchiveAgent();
  const toast = useToast();

  return useCallback(
    ({ serverId, agentId: subagentId }: AgentAddress) => {
      void requestArchiveSubagent(
        { serverId, subagentId },
        {
          getSubagent: (id): ResolveArchiveSubagentDialogInput | undefined =>
            useSessionStore.getState().sessions[serverId]?.agents?.get(id),
          confirm,
          archiveAgent,
          reportError: (error) => {
            toast.error(toErrorMessage(error));
          },
        },
      );
    },
    [archiveAgent, confirm, toast],
  );
}
