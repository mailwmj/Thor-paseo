import type { GamepadKeyEvent } from "../native-contract";
import { createAHold } from "./a-long-press";
import { createYHold, type YHoldSpeech } from "./y-long-press";
import {
  findThorKeyId,
  resolveThorKeyIntent,
  type ThorKeyContext,
  type ThorKeyIntent,
} from "./key-table";
import {
  AssignableKeySchema,
  logicalKeyFor,
  type AssignableKey,
  type PadBindings,
} from "./pad-bindings";

interface PadCapture {
  onKey(key: AssignableKey): void;
  onCancel(): void;
}

let capture: PadCapture | null = null;
const captureListeners = new Set<() => void>();

/** The newest capture owns input until its stop function runs. Cleanup from an older capture is inert. */
export function beginPadCapture(
  onKey: (key: AssignableKey) => void,
  onCancel: () => void,
): () => void {
  const session = { onKey, onCancel };
  capture = session;
  for (const listener of captureListeners) listener();
  return () => {
    if (capture === session) capture = null;
  };
}

function captureKey(event: GamepadKeyEvent, bindings: PadBindings, session: PadCapture): void {
  if (event.action !== "down" || event.repeatCount > 0) return;
  const key = findThorKeyId(event.keyName);
  if (key === null) return;
  if (logicalKeyFor(bindings, key) === "b") {
    session.onCancel();
    return;
  }
  const assignable = AssignableKeySchema.options.find((candidate) => candidate === key);
  if (assignable) session.onKey(assignable);
}

interface PadKeyRouterOptions {
  readBindings(): PadBindings;
  readHydrated(): boolean;
  readContext(): ThorKeyContext;
  speech: YHoldSpeech;
  openFocusedRowMenu(): boolean;
  onIntent(intent: ThorKeyIntent): void;
  schedule?: (run: () => void, delayMs: number) => () => void;
}

export interface PadKeyRouter {
  handle(event: GamepadKeyEvent): void;
  dispose(): void;
}

/** Native and the in-memory tests use the same capture/hold/intent ordering. */
export function createPadKeyRouter(options: PadKeyRouterOptions): PadKeyRouter {
  const pressHold = createYHold(options);
  const rowHold = createAHold(options);
  const pressed = new Set<string>();
  const suppressed = new Set<string>();

  function suspendHolds(): void {
    pressHold.dispose();
    rowHold.dispose();
    for (const key of pressed) suppressed.add(key);
  }
  captureListeners.add(suspendHolds);

  return {
    handle(event) {
      if (event.action === "down") pressed.add(event.keyName);
      else pressed.delete(event.keyName);
      if (!options.readHydrated()) {
        suspendHolds();
        if (event.action === "up") suppressed.delete(event.keyName);
        return;
      }
      if (capture) {
        if (event.action === "down") suppressed.add(event.keyName);
        else suppressed.delete(event.keyName);
        captureKey(event, options.readBindings(), capture);
        return;
      }
      // A settings callback can stop capture on DOWN. That press must remain consumed through UP.
      if (suppressed.has(event.keyName)) {
        if (event.action === "up") suppressed.delete(event.keyName);
        return;
      }
      const decision = pressHold.handle(event);
      if (decision.kind === "consume") return;
      const rowDecision = rowHold.handle(event);
      if (rowDecision.kind === "consume") return;
      const isTap = decision.kind === "tap" || rowDecision.kind === "tap";
      let bindings = options.readBindings();
      if (decision.kind === "tap") bindings = decision.bindings;
      if (rowDecision.kind === "tap") bindings = rowDecision.bindings;
      const keyEvent = isTap ? { ...event, action: "down" as const, repeatCount: 0 } : event;
      const intent = resolveThorKeyIntent({ ...keyEvent, ...options.readContext() }, bindings);
      if (intent) options.onIntent(intent);
    },
    dispose() {
      captureListeners.delete(suspendHolds);
      pressHold.dispose();
      rowHold.dispose();
      pressed.clear();
      suppressed.clear();
    },
  };
}
