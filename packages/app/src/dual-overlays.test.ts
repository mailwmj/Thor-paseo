/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from "vitest";

// Environment stand-ins, not the subject: the unit project cannot parse or resolve a few modules
// the composer and the track rail pull in (Flow sources, Expo native registries). None of them is
// under `src/dual-screen/`, so the poison below still sees any dual-screen evaluation.
vi.mock("@/composer/agent-controls", () => ({
  AgentControls: () => null,
  DraftAgentControls: () => null,
}));
vi.mock("@/components/ui/combobox", () => ({ Combobox: () => null }));
vi.mock("@/components/ui/combobox-trigger", () => ({ ComboboxTrigger: () => null }));
vi.mock("@/components/combined-model-selector", () => ({ CombinedModelSelector: () => null }));
vi.mock("@/hooks/use-image-attachment-picker", () => ({
  useImageAttachmentPicker: () => ({ pickImages: async () => null }),
}));
vi.mock("@/hooks/use-file-picker", () => ({
  useFilePicker: () => ({ pickFiles: async () => null }),
}));
vi.mock("@/screens/workspace/sheet-pane", () => ({ useSheetPanePage: () => null }));

/**
 * Upstream files reach the lower screen's overlays through `src/dual-overlays.ts`, never through
 * `src/dual-screen/` directly. An ordinary build inlines `THOR_DUAL_ENABLED` as false, so the
 * conditional `require` never runs and nothing under `src/dual-screen/` is evaluated — including
 * the native surface registration those modules trigger on import.
 *
 * Modelled on `src/dual-screen/composer/assembly.test.tsx`, which does the same for the layout
 * store, and stricter about the failure: the modules throw a recognisable error so a test cannot
 * pass on some unrelated import failure.
 *
 * The switch-on half is the same conditional `require` shape as `dual-build-mount.tsx` and
 * `dual-top-clean.ts`; the unit project resolves `require` from a CJS context, so that half is
 * covered by the builds and device runs, not here.
 */
const DUAL_MODULE_ERROR = "Unexpected dual-screen module";

/** Vitest wraps a throwing mock factory; the planted error is carried as its cause. */
function plantedMessage(error: unknown): string {
  const cause = (error as { cause?: unknown }).cause;
  return cause instanceof Error ? cause.message : String(cause);
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** Resolves with the error a poisoned import fails with, or null when it loaded. */
async function loadFailure(path: string): Promise<unknown> {
  try {
    await import(/* @vite-ignore */ path);
    return null;
  } catch (error) {
    return error;
  }
}

const pickedFile = async () => "picked";

async function withDualModulesPoisoned(body: () => Promise<void>): Promise<void> {
  const modules = Object.keys(import.meta.glob("./dual-screen/**/*.{ts,tsx}"));
  expect(modules.length).toBeGreaterThan(0);
  for (const path of modules) {
    vi.doMock(path, () => {
      throw new Error(`${DUAL_MODULE_ERROR}: ${path}`);
    });
  }
  try {
    await body();
  } finally {
    for (const path of modules) vi.doUnmock(path);
  }
}

describe("upstream overlay imports", () => {
  it("does not evaluate dual-screen modules when the switch is off", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "0");
    await withDualModulesPoisoned(async () => {
      // The poison is real: reaching a dual-screen module fails with the message this test planted,
      // not with a generic module-resolution error.
      const dualModule = Object.keys(import.meta.glob("./dual-screen/**/*.{ts,tsx}"))[0];
      const failure = await loadFailure(dualModule);
      expect(failure).not.toBeNull();
      expect(plantedMessage(failure)).toBe(`${DUAL_MODULE_ERROR}: ${dualModule}`);

      const overlays = await import("@/dual-overlays");
      expect(overlays.resolveOverlayCompactLayout(true)).toBeUndefined();
      expect(overlays.confirmBottomDialog).toBeUndefined();
      // THOR(bottom-new-workspace): no lower workspace setup entry on a single screen.
      expect(overlays.openBottomWorkspaceFromProject).toBeUndefined();
      // THOR(ux-v2) U-03: no workspace identity slot on a single screen.
      expect(overlays.ThorTopWorkspaceIdentity).toBeNull();
      // THOR(ux-v2) U-04: nothing to mirror on a single screen — the publish is a no-op and the
      // mirror draws nothing, without evaluating the draft-mirror modules.
      overlays.publishDraftMirrorSelection("draft:host:draft_1", {
        providerLabel: "DeepSeek",
        modelLabel: null,
        thinkingLabel: null,
      });
      overlays.clearDraftMirrorSelection("draft:host:draft_1");
      expect(
        overlays.resolveDraftMirrorSelection({
          selectedProvider: "deepseek",
          selectedModel: "deepseek-chat",
          effectiveModelId: "",
          selectedThinkingOptionId: "high",
          providerDefinitions: [{ id: "deepseek", label: "DeepSeek" }],
          availableModels: [],
          availableThinkingOptions: [],
        }),
      ).toEqual({ providerLabel: null, modelLabel: null, thinkingLabel: null });
      expect(
        overlays.ThorTopDraftMirror({
          serverId: "host",
          workspaceId: "ws",
          draft: { tabId: "tab", workspaceId: "ws", draftId: "draft_1" },
        }),
      ).toBeNull();
      const { useApprovalTakeoverSelection } =
        await import("@/agent-stream/approval-takeover-selection");
      expect(useApprovalTakeoverSelection.getState().identity).toBeNull();
      // THOR(git-console): the Git-tab switch is a no-op that never evaluates the console store.
      overlays.showBottomGitTab();
      const target = { isBottomSurface: true, messageInputRef: { current: null } };
      await expect(overlays.runWithPickerFocus(target, pickedFile)).resolves.toBe("picked");
    });
    vi.resetModules();
  }, 30000);

  it("loads the draft composer without evaluating dual-screen modules", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "0");
    await withDualModulesPoisoned(async () => {
      const workspaceTab = await import("@/composer/draft/workspace-tab");
      expect(workspaceTab.WorkspaceDraftComposer).toBeDefined();
      const agentPanel = await import("@/panels/agent-panel");
      expect(agentPanel.AgentConversationPanel).toBeDefined();
    });
    vi.resetModules();
  }, 60000);

  it("loads the composer and the track rail without evaluating dual-screen modules", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "0");
    await withDualModulesPoisoned(async () => {
      const composer = await import("@/composer");
      expect(composer.Composer).toBeDefined();
      const tracks = await import("@/panels/agent-tracks");
      expect(tracks.AgentTracks).toBeDefined();
    });
    vi.resetModules();
  }, 60000);

  it("opens the Git page of the lower 'more' tab via require when the switch is on", async () => {
    vi.resetModules();
    vi.stubEnv("EXPO_PUBLIC_THOR_DUAL", "1");
    const { createRequire } = await import("node:module");
    const moduleApi = (await import("node:module")) as unknown as {
      default: { _resolveFilename: (...args: unknown[]) => string };
    };
    const moduleInstance = moduleApi.default;
    const origResolve = moduleInstance._resolveFilename;
    moduleInstance._resolveFilename = (...args) => {
      const specifier = String(args[0] ?? "");
      if (specifier.includes("surface-compact")) return "mock-surface-compact";
      if (specifier.includes("picker-focus")) return "mock-picker-focus";
      if (specifier.includes("bottom-confirm-dialog")) return "mock-bottom-confirm-dialog";
      if (specifier.includes("console-tab-store")) return "mock-console-tab-store";
      if (specifier.includes("conversation/flash")) return "mock-conversation-flash";
      if (specifier.includes("top/workspace-identity")) return "mock-top-workspace-identity";
      // Already in the barrel but never mocked here, so the switch-on half could not load it.
      if (specifier.includes("top/tab-rail-reveal")) return "mock-tab-rail-reveal";
      if (specifier.includes("top/draft-mirror-store")) return "mock-draft-mirror-store";
      if (specifier.includes("top/draft-mirror")) return "mock-draft-mirror";
      // THOR(right-stick): the upper screen's stick scroll sink (card P2-14b).
      if (specifier.includes("keys/upper-scroll-sink")) return "mock-upper-scroll-sink";
      // THOR(p2-33b): the lower screen's half of the same sink.
      if (specifier.includes("keys/lower-scroll-sink")) return "mock-lower-scroll-sink";
      // THOR(browser): the browser tab's own history, for the B key (card P2-15).
      if (specifier.includes("console/browser-history")) return "mock-browser-history";
      // THOR(speech): the lower screen's mic (card P2-16).
      if (specifier.includes("speech/use-system-speech")) return "mock-use-system-speech";
      // THOR(bottom-new-workspace): the lower workspace setup entry opened from a project row.
      if (specifier.includes("console/open-new-workspace")) return "mock-open-new-workspace";
      return origResolve(...args);
    };

    let activeTab = "input";
    let moreSubpage: string | null = null;
    const req = createRequire(import.meta.url);
    const cache = req.cache as unknown as Record<
      string,
      { id: string; exports: unknown; loaded: boolean }
    >;
    cache["mock-surface-compact"] = {
      id: "mock-surface-compact",
      exports: { resolveOverlayCompactLayout: () => true },
      loaded: true,
    };
    cache["mock-picker-focus"] = {
      id: "mock-picker-focus",
      exports: { runWithPickerFocus: vi.fn() },
      loaded: true,
    };
    cache["mock-bottom-confirm-dialog"] = {
      id: "mock-bottom-confirm-dialog",
      exports: { confirmBottomDialog: vi.fn() },
      loaded: true,
    };
    cache["mock-console-tab-store"] = {
      id: "mock-console-tab-store",
      exports: {
        useConsoleTabStore: {
          getState: () => ({
            get activeTab() {
              return activeTab;
            },
            get moreSubpage() {
              return moreSubpage;
            },
            openMoreSubpage: (subpage: string) => {
              activeTab = "more";
              moreSubpage = subpage;
            },
            // THOR(browser): the palette's "open URL" row opens this page (card P2-15).
            openUrlPrompt: vi.fn(),
          }),
        },
      },
      loaded: true,
    };

    cache["mock-conversation-flash"] = {
      id: "mock-conversation-flash",
      exports: { useTopTabFlash: () => false },
      loaded: true,
    };

    const TopWorkspaceIdentityStub = () => null;
    cache["mock-tab-rail-reveal"] = {
      id: "mock-tab-rail-reveal",
      exports: { useTabRailReveal: vi.fn() },
      loaded: true,
    };
    cache["mock-top-workspace-identity"] = {
      id: "mock-top-workspace-identity",
      exports: { ThorTopWorkspaceIdentity: TopWorkspaceIdentityStub },
      loaded: true,
    };

    const publishDraftMirrorSelection = vi.fn();
    const clearDraftMirrorSelection = vi.fn();
    const resolveDraftMirrorSelection = vi.fn(() => ({
      providerLabel: "DeepSeek",
      modelLabel: "DeepSeek Chat",
      thinkingLabel: "High",
    }));
    cache["mock-draft-mirror-store"] = {
      id: "mock-draft-mirror-store",
      exports: {
        publishDraftMirrorSelection,
        clearDraftMirrorSelection,
        resolveDraftMirrorSelection,
      },
      loaded: true,
    };

    const ThorTopDraftMirrorStub = () => null;
    cache["mock-draft-mirror"] = {
      id: "mock-draft-mirror",
      exports: { ThorTopDraftMirror: ThorTopDraftMirrorStub },
      loaded: true,
    };

    const useUpperScrollSink = vi.fn();
    cache["mock-upper-scroll-sink"] = {
      id: "mock-upper-scroll-sink",
      exports: { useUpperScrollSink },
      loaded: true,
    };

    const useLowerScrollSink = vi.fn();
    cache["mock-lower-scroll-sink"] = {
      id: "mock-lower-scroll-sink",
      exports: { useLowerScrollSink },
      loaded: true,
    };

    const attachBrowserHistory = vi.fn(() => () => {});
    cache["mock-browser-history"] = {
      id: "mock-browser-history",
      exports: { attachBrowserHistory },
      loaded: true,
    };

    const useSystemSpeech = vi.fn(() => ({
      enabled: true,
      listening: false,
      press: () => true,
    }));
    const resolveMicRecording = vi.fn((dictating: boolean) => dictating);
    cache["mock-use-system-speech"] = {
      id: "mock-use-system-speech",
      exports: { useSystemSpeech, resolveMicRecording },
      loaded: true,
    };

    const openBottomWorkspaceFromProject = vi.fn();
    cache["mock-open-new-workspace"] = {
      id: "mock-open-new-workspace",
      exports: { openBottomWorkspaceFromProject },
      loaded: true,
    };

    try {
      const overlays = await import("@/dual-overlays");
      expect(overlays.resolveOverlayCompactLayout(true)).toBe(true);
      overlays.showBottomGitTab();
      expect(activeTab).toBe("more");
      expect(moreSubpage).toBe("git");
      expect(overlays.useTopTabFlash("srv-1", "ag-1")).toBe(false);
      expect(overlays.ThorTopWorkspaceIdentity).toBe(TopWorkspaceIdentityStub);
      // THOR(ux-v2) U-04: the draft mirror reaches the same modules, through the same bridge.
      expect(overlays.ThorTopDraftMirror).toBe(ThorTopDraftMirrorStub);
      // THOR(right-stick): the stick reaches the stream's scroll sink through the same bridge.
      expect(overlays.useUpperScrollSink).toBe(useUpperScrollSink);
      // THOR(p2-33b): the lower screen's conversation page reaches its sink the same way.
      expect(overlays.useLowerScrollSink).toBe(useLowerScrollSink);
      // THOR(browser): B's browser history reaches the same module through the same bridge.
      expect(overlays.attachThorBrowserHistory).toBe(attachBrowserHistory);
      // THOR(speech): the lower screen's mic reaches the system recognizer through the same bridge.
      expect(overlays.useSystemSpeech).toBe(useSystemSpeech);
      expect(overlays.resolveMicRecording).toBe(resolveMicRecording);
      // THOR(bottom-new-workspace): the lower workspace setup entry reaches the console through the same bridge.
      expect(overlays.openBottomWorkspaceFromProject).toBe(openBottomWorkspaceFromProject);
      const selection = { providerLabel: "p", modelLabel: null, thinkingLabel: null };
      overlays.publishDraftMirrorSelection("draft:host:draft_1", selection);
      expect(publishDraftMirrorSelection).toHaveBeenCalledWith("draft:host:draft_1", selection);
      overlays.clearDraftMirrorSelection("draft:host:draft_1");
      expect(clearDraftMirrorSelection).toHaveBeenCalledWith("draft:host:draft_1");
      expect(
        overlays.resolveDraftMirrorSelection({
          selectedProvider: "deepseek",
          selectedModel: "deepseek-chat",
          effectiveModelId: "",
          selectedThinkingOptionId: "high",
          providerDefinitions: [],
          availableModels: [],
          availableThinkingOptions: [],
        }),
      ).toEqual({ providerLabel: "DeepSeek", modelLabel: "DeepSeek Chat", thinkingLabel: "High" });
    } finally {
      moduleInstance._resolveFilename = origResolve;
      delete cache["mock-surface-compact"];
      delete cache["mock-picker-focus"];
      delete cache["mock-bottom-confirm-dialog"];
      delete cache["mock-console-tab-store"];
      delete cache["mock-conversation-flash"];
      delete cache["mock-top-workspace-identity"];
      delete cache["mock-draft-mirror-store"];
      delete cache["mock-draft-mirror"];
      delete cache["mock-upper-scroll-sink"];
      delete cache["mock-lower-scroll-sink"];
      delete cache["mock-tab-rail-reveal"];
      delete cache["mock-browser-history"];
      delete cache["mock-use-system-speech"];
      delete cache["mock-open-new-workspace"];
      vi.resetModules();
    }
  });
});
