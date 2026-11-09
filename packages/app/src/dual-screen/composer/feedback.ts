import { useSyncExternalStore } from "react";
import type { ComposerRetryPayload } from "@/composer/submit";

interface Feedback {
  status: "sending" | "sent" | "failed";
  payload?: ComposerRetryPayload;
  ticket: symbol;
  target: string;
}

export function createSendFeedbackStore() {
  const entries = new Map<string, Feedback>();
  const listeners = new Set<() => void>();
  const handlers = new Map<
    string,
    { owner: symbol; target: string; retry: (payload: ComposerRetryPayload) => void }
  >();
  const notify = () => {
    for (const listener of listeners) listener();
  };
  return {
    get: (key: string) => entries.get(key),
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    register(key: string, target: string, retry: (payload: ComposerRetryPayload) => void) {
      const owner = Symbol();
      handlers.set(key, { owner, target, retry });
      return () => {
        if (handlers.get(key)?.owner === owner) handlers.delete(key);
      };
    },
    retry(key: string) {
      const entry = entries.get(key);
      const handler = handlers.get(key);
      if (entry?.status === "failed" && entry.payload && handler?.target === entry.target)
        handler.retry(entry.payload);
    },
    start(key: string, target: string) {
      const ticket = Symbol();
      entries.set(key, { status: "sending", ticket, target });
      notify();
      return ticket;
    },
    finish(key: string, ticket: symbol, status: "sent" | "failed", payload: ComposerRetryPayload) {
      const entry = entries.get(key);
      if (entry?.ticket !== ticket) return;
      entries.set(key, {
        status,
        ticket,
        target: entry.target,
        ...(status === "failed" ? { payload } : {}),
      });
      notify();
      if (status === "sent")
        setTimeout(() => {
          if (entries.get(key)?.ticket !== ticket) return;
          entries.delete(key);
          notify();
        }, 2500);
    },
  };
}
export const sendFeedback = createSendFeedbackStore();
export function useSendFeedback(key: string) {
  return useSyncExternalStore(
    sendFeedback.subscribe,
    () => sendFeedback.get(key),
    () => sendFeedback.get(key),
  );
}
