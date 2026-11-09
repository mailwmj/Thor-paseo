import { describe, expect, it, vi } from "vitest";
import { createSendFeedbackStore } from "./feedback";

describe("send feedback", () => {
  it("retries the saved payload only through the currently registered target", () => {
    const store = createSendFeedbackStore();
    const payload = { text: "hello", attachments: [] };
    const oldA = vi.fn();
    const unregisterA = store.register("host:a", "a", oldA);
    const ticket = store.start("host:a", "a");
    store.finish("host:a", ticket, "failed", payload);
    unregisterA();
    const b = vi.fn();
    store.register("host:a", "b", b);
    store.retry("host:a");
    expect(oldA).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
    const currentA = vi.fn();
    store.register("host:a", "a", currentA);
    store.retry("host:a");
    expect(currentA).toHaveBeenCalledExactlyOnceWith(payload);
    expect(b).not.toHaveBeenCalled();
  });
  it("does not let an older completion overwrite a newer send", () => {
    const store = createSendFeedbackStore();
    const old = store.start("host:a", "a");
    store.start("host:a", "a");
    store.finish("host:a", old, "sent", { text: "old", attachments: [] });
    expect(store.get("host:a")?.status).toBe("sending");
  });
});
