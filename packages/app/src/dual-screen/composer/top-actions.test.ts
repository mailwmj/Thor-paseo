import { describe, expect, it, vi } from "vitest";
import { createTopComposerActions } from "@/composer/top-surface-actions";

describe("upper composer actions", () => {
  it("routes a lower send to the matching upper conversation and protects the new owner", () => {
    const actions = createTopComposerActions();
    const old = vi.fn();
    const current = vi.fn();
    const releaseOld = actions.register("host", "a", { focus: old, submit: old, sent: old });
    actions.register("host", "a", { focus: current, submit: current, sent: current });
    releaseOld();
    actions.sent("host", "a");
    actions.sent("host", "b");
    expect(old).not.toHaveBeenCalled();
    expect(current).toHaveBeenCalledOnce();
  });
});
