import { describe, expect, it } from "vitest";

import {
  formatTopWorkspaceIdentity,
  resolveTopWorkspaceIdentity,
} from "./workspace-identity-model";

function label(input: { projectName?: string | null; currentBranch?: string | null }) {
  const identity = resolveTopWorkspaceIdentity(input);
  return identity === null ? null : formatTopWorkspaceIdentity(identity);
}

describe("resolveTopWorkspaceIdentity", () => {
  it("names the workspace as project and branch", () => {
    expect(
      resolveTopWorkspaceIdentity({ projectName: "ledger-core", currentBranch: "main" }),
    ).toEqual({ projectName: "ledger-core", branch: "main" });
    expect(label({ projectName: "ledger-core", currentBranch: "main" })).toBe("ledger-core · main");
  });

  it("drops a detached HEAD rather than printing it", () => {
    expect(
      resolveTopWorkspaceIdentity({ projectName: "ledger-core", currentBranch: "HEAD" }),
    ).toEqual({ projectName: "ledger-core", branch: null });
    expect(
      resolveTopWorkspaceIdentity({ projectName: "ledger-core", currentBranch: "   " }),
    ).toEqual({ projectName: "ledger-core", branch: null });
    expect(label({ projectName: "ledger-core", currentBranch: "HEAD" })).toBe("ledger-core");
  });

  it("keeps showing the branch when the project name is unknown", () => {
    expect(resolveTopWorkspaceIdentity({ projectName: null, currentBranch: "feat/x" })).toEqual({
      projectName: "",
      branch: "feat/x",
    });
    expect(label({ projectName: null, currentBranch: "feat/x" })).toBe("feat/x");
  });

  it("renders nothing until the workspace is known", () => {
    expect(resolveTopWorkspaceIdentity({})).toBeNull();
    expect(resolveTopWorkspaceIdentity({ projectName: "", currentBranch: "" })).toBeNull();
    expect(resolveTopWorkspaceIdentity({ projectName: "  ", currentBranch: null })).toBeNull();
  });
});
