import { useCallback, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Keyboard } from "react-native";
import {
  ApprovalOverlayPreemptionContext,
  type ApprovalOverlayPreemption,
} from "@/agent-stream/approval-overlay-preemption";
import { useApprovalTakeoverSelection } from "@/agent-stream/approval-takeover-selection";
import { resetBottomConfirmDialogs } from "./bottom-confirm-dialog";

/**
 * Closes everything the lower surface has open when an approval takes over.
 *
 * THOR(approval-takeover): the approval outranks whatever the user had open down here, so its card
 * is never behind a sheet in this window's stack. The confirmation queue settles every active and
 * queued request `false` first, so an old archive or detach can never run after the takeover ends,
 * and the keyboard drops because the input it belonged to is now behind the card. Nothing reopens
 * afterwards: a finished approval returns the surface to what the user had before it, minus the
 * overlays it cleared.
 */
export function BottomOverlayPreemptionProvider({ children }: { children: ReactNode }) {
  const dismissers = useRef(new Set<() => void>());
  const register = useCallback((dismiss: () => void) => {
    dismissers.current.add(dismiss);
    return () => {
      dismissers.current.delete(dismiss);
    };
  }, []);
  const value = useMemo<ApprovalOverlayPreemption>(() => ({ register }), [register]);

  const identity = useApprovalTakeoverSelection((state) => state.identity);
  const previousIdentity = useRef<string | null>(null);
  useEffect(() => {
    // A new current request — the first of a takeover, or the next one queued behind it — starts a
    // takeover of its own. Resolving the last request leaves the identity null and preempts
    // nothing.
    const started = identity !== null && identity !== previousIdentity.current;
    previousIdentity.current = identity;
    if (!started) return;
    resetBottomConfirmDialogs();
    Keyboard.dismiss();
    // Snapshot: a dismissal can unregister its own overlay while the loop runs.
    // oxlint-disable-next-line unicorn/no-useless-spread -- Iterating a set that changes as it is drained skips entries.
    for (const dismiss of [...dismissers.current]) dismiss();
  }, [identity]);

  return (
    <ApprovalOverlayPreemptionContext.Provider value={value}>
      {children}
    </ApprovalOverlayPreemptionContext.Provider>
  );
}
