/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MessagePayload } from "@/composer/types";

const mocks = vi.hoisted(() => ({
  submit: null as null | ((payload: MessagePayload) => Promise<void>),
  placeholder: "",
  hideSubmitError: false,
  bottomSurface: false,
  clear: vi.fn(),
  prepare: vi.fn(),
  create: vi.fn(),
  navigate: vi.fn(),
  conversation: vi.fn(),
  acceptAgent: vi.fn(),
}));
vi.mock("@/composer", () => ({
  Composer: (props: {
    onSubmitMessage: (payload: MessagePayload) => Promise<void>;
    placeholder: string;
    isBottomSurface: boolean;
    hideSubmitError: boolean;
  }) => {
    mocks.submit = props.onSubmitMessage;
    mocks.placeholder = props.placeholder;
    mocks.bottomSurface = props.isBottomSurface;
    mocks.hideSubmitError = props.hideSubmitError;
    return <div data-testid="new-workspace-composer" />;
  },
}));
vi.mock("@/composer/editing-session", () => ({
  useComposerEditingSession: () => ({}),
  useComposerFullscreen: () => false,
}));
vi.mock("@tanstack/react-query", async (original) => ({
  ...(await original()),
  useQueryClient: () => ({}),
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => (key === "newWorkspace.title" ? "New workspace" : key),
  }),
}));
vi.mock("@/hooks/use-form-preferences", () => ({
  useFormPreferences: () => ({ preferences: { isolation: "local" } }),
}));
vi.mock("@/runtime/host-features", () => ({ useHostFeature: () => true }));
vi.mock("@/runtime/host-runtime", () => ({
  getHostRuntimeStore: () => ({
    getClient: () => ({ isConnected: true }),
    acceptWorkspaceSnapshots: () => {},
    acceptAgentSnapshot: mocks.acceptAgent,
  }),
}));
vi.mock("@/composer/draft/input-draft", () => ({
  useAgentInputDraft: () => ({
    textSource: {},
    editText: () => {},
    textReplacement: {},
    attachments: [],
    setAttachments: () => {},
    clear: mocks.clear,
    composerState: {
      selectedProvider: "codex",
      effectiveModelId: "model",
      effectiveModeId: "plan",
      effectiveThinkingOptionId: "high",
      persistFormPreferences: async () => {},
      agentControls: {},
      commandDraft: {},
    },
  }),
}));
vi.mock("@/screens/new-workspace/create-workspace-with-agent", () => ({
  prepareFirstWorkspaceAgent: mocks.prepare,
  createWorkspaceWithAgent: mocks.create,
}));
vi.mock("@/utils/agent-snapshots", () => ({ normalizeAgentSnapshot: (agent: unknown) => agent }));
vi.mock("@/workspace/legacy-daemon-workspaces", () => ({
  applyLegacyDaemonWorkspaceOwnership: ({ agent }: { agent: unknown }) => agent,
}));
vi.mock("@/utils/navigate-to-agent", () => ({ navigateToAgent: mocks.navigate }));
vi.mock("../console/conversation/open-conversation", () => ({
  openBottomConversation: mocks.conversation,
}));
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { useConsoleTabStore } from "../console/console-tab-store";
import { NewWorkspaceComposer } from "./new-workspace-composer";

const noopFullscreen = () => {};
let container: HTMLDivElement;
let root: Root;
function Dock() {
  const entry = useConsoleTabStore((state) => state.newWorkspace);
  return entry ? (
    <NewWorkspaceComposer entry={entry} compact onFullscreenChange={noopFullscreen} />
  ) : null;
}
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  useConsoleTabStore.getState().reset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const project = hostProjectFromRoute({
    serverId: "host",
    projectId: "project",
    sourceDirectory: "/repo",
  })!;
  useConsoleTabStore.getState().openBottomNewWorkspace({
    serverId: "host",
    project,
    source: "projects",
    sourceFocusId: "row",
  });
  const setup = useConsoleTabStore.getState().newWorkspace!.setup;
  setup.chooseIsolation("worktree");
  setup.chooseBase({
    kind: "branch",
    name: "dev",
    refName: "refs/heads/dev",
    accessibilityLabel: "dev",
  });
  mocks.prepare.mockResolvedValue({
    agent: {
      config: { provider: "codex", model: "model", modeId: "plan", thinkingOptionId: "high" },
      initialPrompt: "hello",
    },
    workspaceNamingAttachments: [],
  });
  act(() => root.render(<Dock />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
const payload: MessagePayload = {
  text: "hello",
  cwd: "/repo",
  attachments: [
    {
      kind: "file",
      attachment: {
        type: "uploaded_file",
        id: "file-1",
        fileName: "notes.txt",
        mimeType: "text/plain",
        size: 4,
        path: "/uploads/notes.txt",
      },
    },
  ],
};

describe("new workspace composer", () => {
  it("sends the selected settings once and opens both screens on success", async () => {
    let complete!: (value: unknown) => void;
    mocks.create.mockImplementation(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    expect(mocks.placeholder).toBe("New workspace");
    expect(mocks.bottomSurface).toBe(true);
    let first!: Promise<void>;
    await act(async () => {
      first = mocks.submit!(payload);
      await Promise.resolve();
      await Promise.resolve();
    });
    await act(async () => {
      await mocks.submit!(payload);
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        payload,
        provider: "codex",
        composerState: expect.objectContaining({
          effectiveModelId: "model",
          effectiveModeId: "plan",
          effectiveThinkingOptionId: "high",
        }),
      }),
    );
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        serverId: "host",
        sourceDirectory: "/repo",
        isolation: "worktree",
        selectedItem: expect.objectContaining({ refName: "refs/heads/dev" }),
        prompt: "hello",
        agent: expect.objectContaining({
          config: expect.objectContaining({
            provider: "codex",
            model: "model",
            modeId: "plan",
            thinkingOptionId: "high",
          }),
        }),
      }),
    );
    await act(async () => {
      complete({ workspaceId: "ws", agentId: "ag", agent: { id: "ag" } });
      await first;
    });
    expect(mocks.clear).toHaveBeenCalledWith("sent");
    expect(mocks.navigate).toHaveBeenCalledWith({
      serverId: "host",
      workspaceId: "ws",
      agentId: "ag",
      asTab: true,
    });
    expect(mocks.conversation).toHaveBeenCalledWith({
      serverId: "host",
      workspaceId: "ws",
      agentId: "ag",
      source: "projects",
      sourceFocusId: "row",
    });
  });
  it("shows the error in the page and keeps the draft on failure", async () => {
    mocks.create.mockRejectedValue(new Error("offline"));
    await act(async () => {
      await expect(mocks.submit!(payload)).rejects.toThrow("offline");
    });
    expect(useConsoleTabStore.getState().newWorkspace).toMatchObject({
      pending: false,
      error: "newWorkspace.errors.createWorkspaceFailed",
    });
    expect(mocks.hideSubmitError).toBe(true);
    expect(mocks.clear).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
    expect(mocks.conversation).not.toHaveBeenCalled();
  });
});
