import { describe, expect, it, vi } from "vitest";
import { createSendFeedbackStore } from "./feedback";

describe("send feedback", () => {
  it("tracks sending, failure and retry for the original agent", () => {
    const store = createSendFeedbackStore();
    const retry = vi.fn();
    const ticket = store.start("host:a");
    expect(store.get("host:a")?.status).toBe("sending");
    store.finish("host:a", ticket, "failed", retry);
    expect(store.get("host:a")?.status).toBe("failed");
    expect(store.get("host:b")).toBeUndefined();
    store.get("host:a")?.retry?.();
    expect(retry).toHaveBeenCalledOnce();
  });
  it("does not let an older completion overwrite a newer send", () => {
    const store = createSendFeedbackStore();
    const old = store.start("host:a");
    store.start("host:a");
    store.finish("host:a", old, "sent");
    expect(store.get("host:a")?.status).toBe("sending");
  });
});
