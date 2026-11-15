import { describe, expect, it } from "vitest";
import { WorkspaceInitialAgentSchema } from "@getpaseo/protocol/messages";
import { QueryClient } from "@tanstack/react-query";
import type { DaemonClient } from "@getpaseo/client/internal/daemon-client";
import { hostProjectFromRoute } from "@/projects/host-project-model";
import {
  createMultiplicityWorkspace,
  createWorkspaceWithAgent,
  prepareFirstWorkspaceAgent,
  runCreateChatAgent,
} from "./create-workspace-with-agent";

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

describe("createWorkspaceWithAgent", () => {
  it("creates the selected worktree and returns both identifiers", async () => {
    const calls: unknown[] = [];
    const merges: unknown[] = [];
    const project = hostProjectFromRoute({
      serverId: "host",
      projectId: "project",
      sourceDirectory: "/repo",
    })!;
    const client = {
      getCheckoutStatus: async (cwd: string) => {
        calls.push({ checkout: cwd });
        return { currentBranch: "main", isGit: true };
      },
      createWorkspace: async (request: unknown) => {
        calls.push(request);
        return {
          workspace: {
            id: "workspace-1",
            projectId: "project",
            projectDisplayName: "repo",
            projectRootPath: "/repo",
            workspaceDirectory: "/repo-wt",
            projectKind: "git",
            workspaceKind: "worktree",
            name: "new",
            status: "running",
          },
          agent: { id: "agent-1" },
        };
      },
    } as unknown as DaemonClient;
    const attachment = { type: "text" as const, mimeType: "text/plain" as const, text: "context" };
    const agent = {
      config: {
        provider: "codex" as const,
        cwd: "/repo",
        model: "model",
        modeId: "plan",
        thinkingOptionId: "high",
      },
      initialPrompt: "hello",
      clientMessageId: "msg-1",
      attachments: [attachment],
    };
    const result = await createWorkspaceWithAgent({
      serverId: "host",
      project,
      sourceDirectory: "/repo",
      isolation: "worktree",
      supportsWorkspaceMultiplicity: true,
      selectedItem: {
        kind: "branch",
        name: "feature",
        refName: "refs/heads/feature",
        accessibilityLabel: "feature",
      },
      branchName: "new-branch",
      metadata: { color: "blue" },
      idempotencyKey: "draft",
      worktreeSlug: "slug",
      queryClient: new QueryClient(),
      resolveClient: () => client,
      mergeWorkspaces: (server, workspaces) => merges.push({ server, workspaces }),
      createFailedMessage: "failed",
      prompt: "hello",
      attachments: [attachment],
      agent,
    });
    expect({ workspaceId: result.workspaceId, agentId: result.agentId }).toEqual({
      workspaceId: "workspace-1",
      agentId: "agent-1",
    });
    expect(calls).toEqual([
      { checkout: "/repo" },
      {
        idempotencyKey: "draft",
        agent,
        onEvent: undefined,
        source: {
          kind: "worktree",
          cwd: "/repo",
          projectId: "project",
          worktreeSlug: "slug",
          action: "branch-off",
          refName: "refs/heads/feature",
          branchName: "new-branch",
        },
        firstAgentContext: { prompt: "hello", attachments: [attachment] },
        metadata: { color: "blue" },
      },
    ]);
    expect(merges).toEqual([
      {
        server: "host",
        workspaces: [expect.objectContaining({ id: "workspace-1", status: "running" })],
      },
    ]);
  });

  it("propagates workspace creation failure", async () => {
    const failure = new Error("offline");
    const client = {
      createWorkspace: async () => {
        throw failure;
      },
    } as unknown as DaemonClient;
    const project = hostProjectFromRoute({
      serverId: "host",
      projectId: "project",
      sourceDirectory: "/repo",
    })!;
    await expect(
      createWorkspaceWithAgent({
        serverId: "host",
        project,
        sourceDirectory: "/repo",
        isolation: "local",
        supportsWorkspaceMultiplicity: true,
        selectedItem: null,
        branchName: null,
        metadata: {},
        idempotencyKey: "draft",
        worktreeSlug: "slug",
        queryClient: new QueryClient(),
        resolveClient: () => client,
        mergeWorkspaces: () => {},
        createFailedMessage: "failed",
        prompt: "hello",
        attachments: [],
        agent: { config: { provider: "codex", cwd: "/repo" }, initialPrompt: "hello" },
      }),
    ).rejects.toBe(failure);
  });
});

describe("prepareFirstWorkspaceAgent", () => {
  it("carries first-message attachments and model choices into the agent request", async () => {
    const file = {
      type: "uploaded_file" as const,
      id: "file-1",
      fileName: "notes.txt",
      mimeType: "text/plain",
      size: 4,
      path: "/uploads/notes.txt",
    };
    const composerState = {
      effectiveModeId: "plan",
      effectiveModelId: "model",
      effectiveThinkingOptionId: "high",
      providerOptions: { temperature: 1 },
      metadata: {},
    } as unknown as Parameters<typeof prepareFirstWorkspaceAgent>[0]["composerState"];
    const result = await prepareFirstWorkspaceAgent({
      payload: { text: "hello", cwd: "/repo", attachments: [{ kind: "file", attachment: file }] },
      composerState,
      provider: "codex",
      draftId: "draft",
      supportsForgeSearch: true,
    });
    expect(result).toEqual({
      agent: {
        config: {
          provider: "codex",
          cwd: "/repo",
          modeId: "plan",
          model: "model",
          thinkingOptionId: "high",
          providerOptions: { temperature: 1 },
        },
        initialPrompt: "hello",
        clientMessageId: "draft:initial-message",
        images: undefined,
        attachments: [file],
      },
      workspaceNamingAttachments: [file],
    });
  });
});

describe("first agent request schema", () => {
  it.each([
    {
      name: "model without thinking options",
      thinking: "",
      model: "model",
      mode: "plan",
      expectedThinking: undefined,
    },
    {
      name: "thinking options not yet loaded",
      thinking: "",
      model: "",
      mode: "",
      expectedThinking: undefined,
    },
    {
      name: "selected thinking option",
      thinking: "high",
      model: "model",
      mode: "plan",
      expectedThinking: "high",
    },
  ])(
    "omits empty optional choices for $name",
    async ({ thinking, model, mode, expectedThinking }) => {
      const composerState = {
        effectiveModeId: mode,
        effectiveModelId: model,
        effectiveThinkingOptionId: thinking,
        providerOptions: undefined,
        metadata: {},
      } as unknown as Parameters<typeof prepareFirstWorkspaceAgent>[0]["composerState"];
      const { agent } = await prepareFirstWorkspaceAgent({
        payload: { text: "hello", cwd: "/repo", attachments: [] },
        composerState,
        provider: "codex",
        draftId: "draft",
        supportsForgeSearch: true,
      });
      const parsed = WorkspaceInitialAgentSchema.parse(agent);
      expect(parsed.config).toMatchObject({
        provider: "codex",
        cwd: "/repo",
        model: model || undefined,
        modeId: mode || undefined,
        thinkingOptionId: expectedThinking,
      });
    },
  );
});
