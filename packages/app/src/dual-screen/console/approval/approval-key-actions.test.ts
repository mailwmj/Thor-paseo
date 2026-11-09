import { describe, expect, it } from "vitest";
import type { AgentPermissionRequest } from "@getpaseo/protocol/agent-types";
import { createApprovalKeyActions } from "./approval-key-actions";
import { resolveApprovalKeyResponse } from "./approval-key-response";

function request(overrides: Partial<AgentPermissionRequest> = {}): AgentPermissionRequest {
  return {
    id: "req_1",
    provider: "claude-code",
    name: "Bash",
    kind: "tool",
    ...overrides,
  };
}

describe("approval key response", () => {
  it("answers with the request's own allow and deny actions", () => {
    const withActions = request({
      actions: [
        { id: "reject", label: "Deny", behavior: "deny", variant: "danger" },
        { id: "accept", label: "Allow", behavior: "allow", variant: "primary" },
      ],
    });
    expect(resolveApprovalKeyResponse(withActions, "allow")).toEqual({
      behavior: "allow",
      selectedActionId: "accept",
    });
    expect(resolveApprovalKeyResponse(withActions, "deny")).toEqual({
      behavior: "deny",
      selectedActionId: "reject",
      message: "Denied by user",
    });
  });

  it("falls back to accept / reject when the provider sends no actions", () => {
    expect(resolveApprovalKeyResponse(request(), "allow")).toEqual({
      behavior: "allow",
      selectedActionId: "accept",
    });
    expect(resolveApprovalKeyResponse(request(), "deny")).toEqual({
      behavior: "deny",
      selectedActionId: "reject",
      message: "Denied by user",
    });
  });

  it("prefers the first action of each behaviour", () => {
    const withSeveral = request({
      actions: [
        { id: "allow-once", label: "Once", behavior: "allow" },
        { id: "allow-always", label: "Always", behavior: "allow" },
        { id: "deny", label: "Deny", behavior: "deny" },
      ],
    });
    expect(resolveApprovalKeyResponse(withSeveral, "allow")?.behavior).toBe("allow");
    expect(resolveApprovalKeyResponse(withSeveral, "allow")).toMatchObject({
      selectedActionId: "allow-once",
    });
    expect(resolveApprovalKeyResponse(withSeveral, "deny")).toMatchObject({
      selectedActionId: "deny",
    });
  });

  it("has nothing to allow on a question form, whose answer comes from the form", () => {
    expect(resolveApprovalKeyResponse(request({ kind: "question" }), "allow")).toBeNull();
    expect(resolveApprovalKeyResponse(request({ kind: "question" }), "deny")).toEqual({
      behavior: "deny",
      message: "Dismissed by user",
    });
  });
});

describe("approval key actions registry", () => {
  it("has nothing to answer before a card registers", () => {
    const actions = createApprovalKeyActions();
    expect(actions.respond("allow")).toBe(false);
  });

  it("routes a press to the registered card and stops after it unmounts", () => {
    const actions = createApprovalKeyActions();
    const card = { respond: (behavior: string) => behavior === "deny" };
    const unregister = actions.register(card.respond);
    expect(actions.respond("deny")).toBe(true);
    expect(actions.respond("allow")).toBe(false);
    unregister();
    expect(actions.respond("deny")).toBe(false);
  });

  it("lets the newest card own the keys and keeps an older owner from clearing it", () => {
    const actions = createApprovalKeyActions();
    const first = actions.register(() => false);
    const second = actions.register(() => true);
    first();
    expect(actions.respond("allow")).toBe(true);
    second();
    expect(actions.respond("allow")).toBe(false);
  });
});
