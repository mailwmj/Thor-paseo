import { useSyncExternalStore } from "react";

interface Feedback {
  status: "sending" | "sent" | "failed";
  retry?: () => void;
  ticket: symbol;
}

export function createSendFeedbackStore() {
  const entries = new Map<string, Feedback>();
  const listeners = new Set<() => void>();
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
    start(key: string) {
      const ticket = Symbol();
      entries.set(key, { status: "sending", ticket });
      notify();
      return ticket;
    },
    finish(key: string, ticket: symbol, status: "sent" | "failed", retry?: () => void) {
      if (entries.get(key)?.ticket !== ticket) return;
      entries.set(key, { status, ticket, retry });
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
