import { z } from "zod";
import type { ThorKeyId } from "./key-table";

export const AssignableKeySchema = z.enum([
  "x",
  "y",
  "l1",
  "r1",
  "l2",
  "r2",
  "l3",
  "r3",
  "select",
  "start",
]);
export type AssignableKey = z.infer<typeof AssignableKeySchema>;
export type Gesture = "press" | "hold";

const ActionKeySchema = AssignableKeySchema.nullable();
const PadActionsSchema = z.strictObject({
  "send-to-top": ActionKeySchema,
  "focus-input": ActionKeySchema,
  "push-to-talk": ActionKeySchema,
  "reminder-previous": ActionKeySchema,
  "reminder-next": ActionKeySchema,
  "workspace-previous": ActionKeySchema,
  "workspace-next": ActionKeySchema,
  "previous-top-tab": ActionKeySchema,
  "new-agent": ActionKeySchema,
  "bottom-tab-input": ActionKeySchema,
  "toggle-terminal-pass-through": ActionKeySchema,
});
export type PadActionId = keyof z.infer<typeof PadActionsSchema>;
export const PAD_ACTION_IDS = PadActionsSchema.keyof().options;

function gestureForAction(action: PadActionId): Gesture {
  return action === "push-to-talk" ? "hold" : "press";
}

export const PadBindingsSchema = z
  .strictObject({
    version: z.literal(1),
    swapAB: z.boolean(),
    actions: PadActionsSchema,
  })
  .superRefine((bindings, context) => {
    const reason = terminalToggleError(bindings.actions["toggle-terminal-pass-through"]);
    if (reason) context.addIssue({ code: "custom", message: reason });
    const occupied = new Set<string>();
    for (const action of PAD_ACTION_IDS) {
      const key = bindings.actions[action];
      if (key === null) continue;
      const slot = `${key}:${gestureForAction(action)}`;
      if (occupied.has(slot)) context.addIssue({ code: "custom", message: "duplicate-binding" });
      occupied.add(slot);
    }
  });
export type PadBindings = z.infer<typeof PadBindingsSchema>;

export const DEFAULT_PAD_BINDINGS: PadBindings = {
  version: 1,
  swapAB: false,
  actions: {
    "send-to-top": "x",
    "focus-input": "y",
    "push-to-talk": "y",
    "reminder-previous": "l1",
    "reminder-next": "r1",
    "workspace-previous": "l2",
    "workspace-next": "r2",
    "previous-top-tab": "select",
    "new-agent": "start",
    "bottom-tab-input": "r3",
    "toggle-terminal-pass-through": "l3",
  },
};

export type PadBindingFailureReason = "terminal-toggle-required" | "terminal-toggle-key";
export type PadBindingResult =
  | { ok: true; bindings: PadBindings }
  | { ok: false; reason: PadBindingFailureReason };

function terminalToggleError(key: AssignableKey | null): PadBindingFailureReason | null {
  if (key === null) return "terminal-toggle-required";
  if (key === "x" || key === "y") return "terminal-toggle-key";
  return null;
}

export function assignPadAction(
  bindings: PadBindings,
  action: PadActionId,
  key: AssignableKey | null,
): PadBindingResult {
  const actions = { ...bindings.actions };
  const occupant = key === null ? null : padActionAt(bindings, key, gestureForAction(action));
  if (occupant !== null) actions[occupant] = actions[action];
  actions[action] = key;
  const next = { ...bindings, actions };
  const reason = terminalToggleError(next.actions["toggle-terminal-pass-through"]);
  return reason ? { ok: false, reason } : { ok: true, bindings: next };
}

export function resetPadAction(bindings: PadBindings, action: PadActionId): PadBindingResult {
  return assignPadAction(bindings, action, DEFAULT_PAD_BINDINGS.actions[action]);
}

export function resetAllPadBindings(): PadBindings {
  return { ...DEFAULT_PAD_BINDINGS, actions: { ...DEFAULT_PAD_BINDINGS.actions } };
}

export function logicalKeyFor(bindings: PadBindings, physicalKeyId: ThorKeyId): ThorKeyId {
  if (!bindings.swapAB) return physicalKeyId;
  if (physicalKeyId === "a") return "b";
  if (physicalKeyId === "b") return "a";
  return physicalKeyId;
}

export function padActionAt(
  bindings: PadBindings,
  key: ThorKeyId,
  gesture: Gesture,
): PadActionId | null {
  return (
    PAD_ACTION_IDS.find(
      (action) => bindings.actions[action] === key && gestureForAction(action) === gesture,
    ) ?? null
  );
}

export function physicalKeyForAction(
  bindings: PadBindings,
  action: PadActionId,
): AssignableKey | null {
  return bindings.actions[action];
}

export function physicalKeyForLogical(bindings: PadBindings, logicalKey: ThorKeyId): ThorKeyId {
  return logicalKeyFor(bindings, logicalKey);
}
