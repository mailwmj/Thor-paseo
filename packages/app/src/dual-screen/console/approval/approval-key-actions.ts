/**
 * THOR(gamepad-keys): the bridge from a gamepad press to the approval card that is on screen.
 *
 * The card owns its request and its controller; the key host only knows that an approval is up. The
 * card registers itself here while it is mounted, so A/B answer through the same controller its
 * buttons use, and nothing is answered when no card is mounted.
 */
type Responder = (behavior: "allow" | "deny") => boolean;

export function createApprovalKeyActions() {
  let responder: Responder | null = null;
  let owner: symbol | null = null;

  return {
    register(next: Responder): () => void {
      const token = Symbol("approval-key-actions");
      owner = token;
      responder = next;
      return () => {
        if (owner !== token) return;
        owner = null;
        responder = null;
      };
    },
    /** False when the press has nothing to answer (a question form, or no card at all). */
    respond(behavior: "allow" | "deny"): boolean {
      return responder ? responder(behavior) : false;
    },
  };
}

export const approvalKeyActions = createApprovalKeyActions();
