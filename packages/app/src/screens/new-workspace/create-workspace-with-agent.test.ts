import { describe, expect, it } from "vitest";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { createMultiplicityWorkspace, runCreateChatAgent } from "./create-workspace-with-agent";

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

describe("runCreateChatAgent", () => {
  it("forwards the message and composer choices and keeps the draft when creation fails", async () => {
    const failure = new Error("creation failed");
    const requests: unknown[] = [];
    const cleared: string[] = [];
    const composerState = {
      selectedProvider: "codex",
      effectiveModeId: "plan",
      effectiveModelId: "model",
      effectiveThinkingOptionId: "high",
      providerOptions: {},
      metadata: {},
    } as unknown as NonNullable<Parameters<typeof runCreateChatAgent>[0]["composerState"]>;
    await expect(
      runCreateChatAgent({
        payload: { text: "hello", attachments: [], cwd: "/repo" },
        composerState,
        ensureWorkspace: async (request) => {
          requests.push(request);
          throw failure;
        },
        serverId: "host",
        draftKey: "draft",
        draftId: "draft",
        draftContextScopeKey: null,
        clearDraft: (lifecycle) => cleared.push(lifecycle),
        supportsForgeSearch: false,
        resolveClient: () => {
          throw new Error("unexpected client");
        },
        isStillOnCreateScreen: () => true,
        labels: { composerStateRequired: "composer required", selectModel: "model required" },
      }),
    ).rejects.toBe(failure);
    expect(requests).toEqual([
      expect.objectContaining({
        cwd: "/repo",
        prompt: "hello",
        attachments: [],
        withInitialAgent: true,
        agent: expect.objectContaining({
          config: {
            provider: "codex",
            cwd: "/repo",
            modeId: "plan",
            model: "model",
            thinkingOptionId: "high",
            providerOptions: {},
          },
          initialPrompt: "hello",
          clientMessageId: "draft:initial-message",
        }),
      }),
    ]);
    expect(cleared).toEqual([]);
  });
});
