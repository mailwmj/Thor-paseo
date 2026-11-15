import { describe, expect, it } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { createMultiplicityWorkspace } from "./create-workspace-with-agent";

describe("createMultiplicityWorkspace", () => {
  it("passes workspace and agent settings to the daemon and propagates errors", async () => {
    const failure = new Error("daemon unavailable");
    const requests: unknown[] = [];
    const client = {
      createWorkspace: async (request: unknown) => {
        requests.push(request);
        throw failure;
      },
    } as unknown as DaemonClient;
    const project = hostProjectFromRoute({
      serverId: "host",
      projectId: "project",
      sourceDirectory: "/repo",
    })!;
    const agent = {
      config: { provider: "codex" as const, cwd: "/repo", model: "model", modeId: "mode" },
      initialPrompt: "hello",
    };
    await expect(
      createMultiplicityWorkspace({
        idempotencyKey: "draft",
        worktreeSlug: "branch",
        client,
        isolation: "worktree",
        project,
        sourceDirectory: "/repo",
        checkoutRequest: undefined,
        branchName: null,
        metadata: {},
        withInitialAgent: true,
        agent,
        prompt: " hello ",
        attachments: [],
        mergeWorkspaces: () => {},
        serverId: "host",
        createFailedMessage: "failed",
      }),
    ).rejects.toBe(failure);
    expect(requests).toEqual([
      {
        idempotencyKey: "draft",
        agent,
        onEvent: undefined,
        source: { kind: "worktree", cwd: "/repo", projectId: "project", worktreeSlug: "branch" },
        firstAgentContext: { prompt: "hello", attachments: [] },
      },
    ]);
  });
});
