import { describe, expect, it } from "vitest";
import type { AgentPermissionRequest } from "@getpaseo/protocol/agent-types";
import { resolveApprovalToolTitle } from "./approval-tool-title";

/** The resource files hold the real wording; the resolver only picks the key. */
const t = (key: string) => key.replace("console.approval.tool.", "");

function request(overrides: Partial<AgentPermissionRequest>): AgentPermissionRequest {
  return {
    id: "req-1",
    provider: "codex",
    name: "CodexBash",
    kind: "tool",
    ...overrides,
  };
}

describe("resolveApprovalToolTitle", () => {
  it("names a command tool in the UI's language", () => {
    expect(resolveApprovalToolTitle(request({ name: "CodexBash" }), t)).toBe("runCommand");
    expect(resolveApprovalToolTitle(request({ name: "Bash" }), t)).toBe("runCommand");
    expect(resolveApprovalToolTitle(request({ name: "shell" }), t)).toBe("runCommand");
  });

  it("tells a file edit from a file write and a file read", () => {
    expect(resolveApprovalToolTitle(request({ name: "Edit" }), t)).toBe("editFile");
    expect(resolveApprovalToolTitle(request({ name: "str_replace_editor" }), t)).toBe("editFile");
    expect(resolveApprovalToolTitle(request({ name: "Write" }), t)).toBe("writeFile");
    expect(resolveApprovalToolTitle(request({ name: "Read" }), t)).toBe("readFile");
    expect(resolveApprovalToolTitle(request({ name: "WebFetch" }), t)).toBe("networkRequest");
    expect(resolveApprovalToolTitle(request({ name: "http_request" }), t)).toBe("networkRequest");
  });

  it("keeps the provider's noun for a tool it does not know, without the arguments", () => {
    expect(
      resolveApprovalToolTitle(
        request({ name: "CodexMcpElicitation", title: "MCP approval: linear" }),
        t,
      ),
    ).toBe("MCP approval");
    expect(
      resolveApprovalToolTitle(
        request({ name: "custom_tool", title: "Approve custom tool: with args" }),
        t,
      ),
    ).toBe("Approve custom tool");
  });

  it("falls back to the tool's own name when the provider sends no title", () => {
    expect(resolveApprovalToolTitle(request({ name: "custom_tool" }), t)).toBe("custom_tool");
  });

  it("leaves a plan request to the card's own title", () => {
    expect(resolveApprovalToolTitle(request({ kind: "plan", name: "ExitPlanMode" }), t)).toBeNull();
  });
});
