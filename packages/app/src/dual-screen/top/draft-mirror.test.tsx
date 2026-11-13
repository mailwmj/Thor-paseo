/** @vitest-environment jsdom */
/**
 * The upper screen's draft tab has no composer of its own in dual-screen mode: everything it shows
 * comes from the lower screen. These tests pin that it names the draft's workspace and pick, echoes
 * the text being typed there, and leaves the import entry reachable now that the lower composer
 * dropped it (F-01).
 */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  draftText: "hello world",
  openImportSheet: vi.fn(),
  /** The workspace the draft will be created in: its display name and its live checkout. */
  workspaceName: "feature-x",
  currentBranch: "main" as string | null,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", resolvedLanguage: "en" },
  }),
}));

// The branch rule itself is the real one (R1-17); only the project name is stubbed.
vi.mock("@/hooks/sidebar-workspaces-view-model", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  projectNameForWorkspace: () => "ledger-core",
}));

vi.mock("@/stores/session-store-hooks", () => ({
  useWorkspaceFields: (
    _serverId: string,
    _workspaceId: string,
    select: (workspace: unknown) => unknown,
  ) =>
    select({
      name: state.workspaceName,
      gitRuntime: state.currentBranch === null ? undefined : { currentBranch: state.currentBranch },
    }),
}));

vi.mock("@/panels/pane-context", () => ({
  usePaneContext: () => ({ openImportSheet: state.openImportSheet }),
}));

// The draft store is persisted; only the text the mirror reads matters here.
vi.mock("@/stores/draft-store", () => ({
  useDraftStore: (select: (state: unknown) => unknown) =>
    select({
      drafts: {
        "draft:host:draft_1": {
          lifecycle: "active",
          input: { text: state.draftText, attachments: [] },
        },
      },
    }),
}));

vi.stubGlobal("React", React);

import type { DraftConversation } from "@/composer/draft/timeline";
import { ThorTopDraftMirror } from "./draft-mirror";
import {
  clearDraftMirrorSelection,
  formatDraftMirrorSelection,
  publishDraftMirrorSelection,
  resolveDraftMirrorSelection,
} from "./draft-mirror-store";

const DRAFT: DraftConversation = { tabId: "tab-1", workspaceId: "ws-1", draftId: "draft_1" };
const DRAFT_KEY = "draft:host:draft_1";

function renderMirror() {
  return render(<ThorTopDraftMirror serverId="host" workspaceId="ws-1" draft={DRAFT} />);
}

beforeEach(() => {
  state.draftText = "hello world";
  state.openImportSheet.mockClear();
  state.workspaceName = "feature-x";
  state.currentBranch = "main";
  publishDraftMirrorSelection(DRAFT_KEY, {
    providerLabel: "DeepSeek",
    modelLabel: "DeepSeek Chat",
    thinkingLabel: "High",
  });
});

afterEach(() => {
  cleanup();
  clearDraftMirrorSelection(DRAFT_KEY);
});

describe("the upper screen's draft tab", () => {
  it("names what the draft will create and quotes the pick made on the lower screen", () => {
    renderMirror();

    expect(screen.getByText("panels.draft.newAgent")).toBeTruthy();
    expect(screen.getByText("ledger-core · main")).toBeTruthy();
    expect(screen.getByText("DeepSeek · DeepSeek Chat · High")).toBeTruthy();
  });

  // R1-17: the tab says "New Agent @ ledger-core/main", so the mirror has to say "main" too.
  it("names the checkout the agent will be created on, not the workspace's own name", () => {
    state.workspaceName = "feature/checkout-split";
    state.currentBranch = "main";
    renderMirror();

    expect(screen.getByText("ledger-core · main")).toBeTruthy();
    expect(screen.queryByText(/feature\/checkout-split/)).toBeNull();
  });

  it("falls back to the workspace's own name before git reports a branch", () => {
    state.workspaceName = "feature-x";
    state.currentBranch = null;
    renderMirror();

    expect(screen.getByText("ledger-core · feature-x")).toBeTruthy();
  });

  it("echoes the text being typed on the lower screen", () => {
    renderMirror();

    expect(screen.getByText("hello world")).toBeTruthy();
  });

  it("shows only the last eight lines of a long draft", () => {
    state.draftText = Array.from({ length: 10 }, (_, index) => `line ${index + 1}`).join("\n");
    renderMirror();

    expect(screen.getByText(/line 3/)).toBeTruthy();
    expect(screen.queryByText(/line 2\b/)).toBeNull();
  });

  it("shows no text at all while the draft is empty", () => {
    state.draftText = "";
    renderMirror();

    // The import entry is the only thing left below the named pick.
    expect(screen.getByText("importSession.title")).toBeTruthy();
    expect(screen.queryByText(/hello/)).toBeNull();
  });

  it("keeps the import entry reachable from the upper screen", () => {
    renderMirror();

    fireEvent.click(screen.getByText("importSession.title"));
    expect(state.openImportSheet).toHaveBeenCalledTimes(1);
  });

  it("shows nothing stale for a draft the lower screen never published", () => {
    clearDraftMirrorSelection(DRAFT_KEY);
    renderMirror();

    expect(screen.queryByText(/DeepSeek/)).toBeNull();
  });
});

describe("resolveDraftMirrorSelection", () => {
  it("names the pick the way the lower composer's own controls do", () => {
    expect(
      resolveDraftMirrorSelection({
        selectedProvider: "deepseek",
        selectedModel: "deepseek-chat",
        effectiveModelId: "",
        selectedThinkingOptionId: "high",
        providerDefinitions: [{ id: "deepseek", label: "DeepSeek" }],
        availableModels: [{ id: "deepseek-chat", label: "DeepSeek Chat" }],
        availableThinkingOptions: [{ id: "high", label: "High" }],
      }),
    ).toEqual({ providerLabel: "DeepSeek", modelLabel: "DeepSeek Chat", thinkingLabel: "High" });
  });

  it("falls back to the effective model and to an unlabelled id", () => {
    expect(
      resolveDraftMirrorSelection({
        selectedProvider: "codex",
        selectedModel: "",
        effectiveModelId: "gpt-5",
        selectedThinkingOptionId: "",
        providerDefinitions: [],
        availableModels: [],
        availableThinkingOptions: [],
      }),
    ).toEqual({ providerLabel: "codex", modelLabel: "gpt-5", thinkingLabel: null });
  });
});

describe("formatDraftMirrorSelection", () => {
  it("joins the parts the composer has chosen", () => {
    expect(
      formatDraftMirrorSelection({
        providerLabel: "DeepSeek",
        modelLabel: "DeepSeek Chat",
        thinkingLabel: "High",
      }),
    ).toBe("DeepSeek · DeepSeek Chat · High");
  });

  it("drops parts that are missing instead of leaving empty separators", () => {
    expect(
      formatDraftMirrorSelection({ providerLabel: "Codex", modelLabel: null, thinkingLabel: null }),
    ).toBe("Codex");
  });

  it("has nothing to say before the composer picks a provider", () => {
    expect(
      formatDraftMirrorSelection({ providerLabel: null, modelLabel: null, thinkingLabel: null }),
    ).toBeNull();
  });
});
