import { useEffect } from "react";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { permissionIdentity } from "@/agent-stream/permission-request-controller";
import { dualLog } from "../../dual-screen-connection";

/**
 * Publishes the request the lower card shows, which is what turns the upper card read-only and
 * makes the lower controller the only submitter.
 *
 * Call it from the component that renders the lower card, below its error boundary. An effect runs
 * only for a committed tree: if the card (or anything under the boundary) fails to render, the
 * identity is never published, and if it fails later the unmount clears it. The upper card stays
 * answerable in both cases, so no request can end up with a read-only card on each screen.
 */
export function useBottomOwnsRequest(serverId: string, key: string): void {
  useEffect(() => {
    const identity = permissionIdentity(serverId, key);
    const selection = useApprovalTakeoverSelection;
    selection.getState().setIdentity(identity);
    dualLog(`approval card mounted key=${key}`);
    return () => {
      // A successor card publishes in the same commit; only clear what this card published.
      if (selection.getState().identity === identity) selection.getState().setIdentity(null);
      dualLog(`approval card unmounted key=${key}`);
    };
  }, [serverId, key]);
}
