/** @vitest-environment jsdom */
import React, { act, useCallback, useEffect } from "react";
import { i18n } from "@/i18n/i18next";
import {
  COMPOSER_PILL_MIN_HEIGHT,
  resolveComposerPillClearance,
  resolveComposerTrackControlClearance,
} from "@/composer/pill-styles";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import {
  ComposerEditingSessions,
  ComposerEditingSessionsProvider,
} from "@/composer/editing-session";
import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";

const state = vi.hoisted(() => ({
  active: true,
  mounted: true,
  imeDp: 0,
  shellMounts: 0,
  shellUnmounts: 0,
  layout: undefined as unknown,
  text: "",
  finish: undefined as
    | undefined
    | ((
        result: "submitted" | "failed",
        payload: import("@/composer/submit").ComposerRetryPayload,
      ) => void),
}));
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("@/dual-screen/dual-screen-store", () => ({
  useDualActive: () => state.active,
  useDualSurfaceMounted: () => state.mounted,
  useBottomSurfaceMetrics: () => ({ widthDp: 538, heightDp: 800 }),
  useBottomImeInset: () => state.imeDp,
}));
vi.mock("@/dual-screen/shared/visible-workspace", () => ({
  useVisibleWorkspace: () => ({ ready: true, selection: { serverId: "host", workspaceId: "ws" } }),
}));
vi.mock("@/dual-screen/console", () => ({
  ConsoleShell: () => {
    useEffect(() => {
      state.shellMounts++;
      return () => {
        state.shellUnmounts++;
      };
    }, []);
    return <div>console</div>;
  },
}));
vi.mock("./keyboard-shift", () => ({
  BottomKeyboardShiftProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/composer/tracks", () => ({
  ComposerTrackBar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/composer/dock", () => ({
  ComposerDock: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/composer", () => ({ Composer: () => <div data-testid="disabled" /> }));
vi.mock("@/composer/draft/input-draft", () => ({ useAgentInputDraft: () => ({}) }));
vi.mock("@/panels/agent-tracks", () => ({
  AgentTracks: ({
    trailingContent,
    parentAgentId,
  }: {
    trailingContent: React.ReactNode;
    parentAgentId: string | null;
  }) => (
    <div data-testid="tracks" data-parent={parentAgentId ?? ""}>
      {trailingContent}
    </div>
  ),
}));
vi.mock("@/subagents/parent", () => ({
  useParentAgentId: (_server: string, id: string) => (id === "b" ? "a" : null),
}));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (s: unknown) => unknown) =>
    selector({
      sessions: {
        host: {
          agents: new Map([
            ["a", { title: "A", cwd: "/a" }],
            ["b", { title: "B", cwd: "/b" }],
          ]),
        },
      },
    }),
}));
vi.mock("@/stores/workspace-layout-store", () => {
  const store = (selector: (s: unknown) => unknown) =>
    selector({ layoutByWorkspace: { "host:ws": state.layout } });
  store.getState = () => ({});
  return { useWorkspaceLayoutStore: store, collectAllTabs, findPaneById };
});
vi.mock("@/panels/agent-panel", () => ({
  ActiveAgentComposer: ({
    agentId,
    placeholder,
    editingSession,
    onSendStart,
  }: {
    agentId: string;
    placeholder: string;
    onSendStart: import("@/composer/submit").ComposerSendFeedback;
    editingSession: import("@/composer/editing-session").ComposerEditingSession;
  }) => {
    useEffect(
      () =>
        editingSession.attachEditor({
          getText: () => state.text,
          replaceText: (text) => {
            state.text = text;
          },
          focus: () => {},
        }),
      [editingSession],
    );
    const send = useCallback(() => {
      state.finish = onSendStart();
    }, [onSendStart]);
    return (
      <div data-testid="editor" data-placeholder={placeholder} onClick={send}>
        {agentId}
      </div>
    );
  },
  DraftComposerSection: ({
    draft,
    onSendStart,
  }: {
    draft: { draftId: string };
    onSendStart: import("@/composer/submit").ComposerSendFeedback;
  }) => {
    const send = useCallback(() => {
      state.finish = onSendStart();
    }, [onSendStart]);
    // F-01: the draft composer renders upstream's "import session" pill whenever the pane context
    // carries a handler, so the surface's handler is what this test needs to observe.
    const { openImportSheet } = usePaneContext();
    return (
      <button
        type="button"
        data-testid="draft-editor"
        data-draft={draft.draftId}
        data-import-sheet={openImportSheet ? "yes" : "no"}
        onClick={send}
      >
        draft
      </button>
    );
  },
}));

import { BottomComposerScreen } from "./bottom-composer";
import { usePaneContext } from "@/panels/pane-context";
import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";

function layout(kind: "agent" | "terminal", id: string): WorkspaceLayout {
  const target = kind === "agent" ? { kind, agentId: id } : { kind, terminalId: id };
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: [id],
        focusedTabId: id,
        tabs: [{ tabId: id, target, createdAt: 1 }],
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
}

function draftLayout(): WorkspaceLayout {
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: ["a"],
        focusedTabId: "a",
        tabs: [{ tabId: "a", target: { kind: "draft", draftId: "d" }, createdAt: 1 }],
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
}

describe("bottom composer screen", () => {
  it("mounts the focused editor, routes upper commands to it and unmounts on single screen", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={sessions}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });
    state.active = true;
    state.mounted = true;
    state.shellMounts = 0;
    state.shellUnmounts = 0;
    state.text = "";
    state.layout = layout("agent", "a");
    await render();
    expect(node.querySelectorAll('[data-testid="editor"]')).toHaveLength(1);
    expect(node.textContent).toContain("a");
    sessions
      .get("host:ws", "a", JSON.stringify({ kind: "agent", agentId: "a" }), "chat")
      .insertCommand("/review");
    expect(state.text).toBe("/review ");
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="editor"]')!.click();
    });
    expect(node.textContent).toContain(i18n.t("composer.bottom.sending"));
    state.layout = layout("agent", "b");
    await render();
    await act(async () => {
      state.finish!("failed", { text: "hello", attachments: [] });
    });
    expect(node.textContent).not.toContain(i18n.t("composer.bottom.failed"));
    state.layout = layout("agent", "a");
    await render();
    expect(node.textContent).toContain(i18n.t("composer.bottom.failed"));
    // The rail reserves the shared pill geometry, and the failed send is a full touch target.
    const rail = node.querySelector<HTMLElement>('[data-testid="track-rail"]')!;
    expect(parseFloat(rail.style.height)).toBe(resolveComposerTrackControlClearance(true));
    const failedButton = Array.from(node.querySelectorAll<HTMLElement>('[role="button"]')).find(
      (button) => button.textContent?.includes(i18n.t("composer.bottom.failed")),
    )!;
    const retryHitHeight = COMPOSER_PILL_MIN_HEIGHT + resolveComposerPillClearance(true);
    expect(retryHitHeight).toBeGreaterThanOrEqual(40);
    expect(parseFloat(failedButton.style.minHeight)).toBe(retryHitHeight);
    state.layout = layout("agent", "b");
    await render();
    expect(node.querySelectorAll('[data-testid="editor"]')).toHaveLength(1);
    expect(node.textContent).toContain("b");
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-placeholder")).toBe(
      i18n.t("composer.bottom.reply", { agent: "B" }),
    );
    // Upstream's back-to-parent pill stays; it is navigation, not the recipient's name.
    expect(node.querySelector('[data-testid="tracks"]')?.getAttribute("data-parent")).toBe("a");
    state.layout = layout("agent", "missing");
    await render();
    expect(node.querySelector('[data-testid="disabled"]')).not.toBeNull();
    state.layout = layout("terminal", "t");
    await render();
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();
    expect(node.querySelector('[data-testid="disabled"]')).not.toBeNull();
    expect(state.shellMounts).toBe(1);
    expect(state.shellUnmounts).toBe(0);
    // A suspended window keeps the surface, so the tree stays mounted: this is what keeps the open
    // console page and the editing session across a trip to the background.
    state.layout = layout("agent", "a");
    state.active = false;
    await render();
    expect(node.querySelectorAll('[data-testid="editor"]')).toHaveLength(1);
    expect(state.shellUnmounts).toBe(0);
    state.active = true;
    state.mounted = false;
    await render();
    expect(node.innerHTML).toBe("");
    expect(state.shellUnmounts).toBe(1);
    await act(async () => root.unmount());
  });
  it("keeps draft send feedback when creation turns its tab into an agent", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={sessions}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });
    state.active = true;
    state.mounted = true;
    state.layout = draftLayout();
    await render();
    await act(async () => {
      node.querySelector<HTMLButtonElement>('[data-testid="draft-editor"]')!.click();
    });
    expect(node.textContent).toContain(i18n.t("composer.bottom.sending"));
    state.layout = layout("agent", "a");
    await render();
    await act(async () => {
      state.finish!("submitted", { text: "hello", attachments: [] });
    });
    expect(node.textContent).toContain(i18n.t("composer.bottom.sent"));
    await act(async () => root.unmount());
  });

  it("aims the single editor at the upper draft, then at the agent it created", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={sessions}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });
    state.active = true;
    useConsoleTabStore.getState().reset();
    state.layout = draftLayout();
    await render();

    // P2-UX D5: while the upper tab is a draft, the draft's own composer is the one editor — its
    // provider/model/thinking pills come with it, and no agent editor competes with it.
    const draftEditor = node.querySelector<HTMLElement>('[data-testid="draft-editor"]');
    expect(draftEditor?.getAttribute("data-draft")).toBe("d");
    // F-01: no import sheet here. The pill it would render took a whole row and pushed the draft
    // composer off the screen, and pressing it did nothing; import lives on the upper tab (U-04).
    expect(draftEditor?.getAttribute("data-import-sheet")).toBe("no");
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();
    expect(node.querySelector('[data-testid="disabled"]')).toBeNull();

    // The first instruction creates the agent: upstream retargets the tab, and the same editor
    // follows it to the new agent.
    state.layout = layout("agent", "a");
    await render();
    expect(node.querySelector('[data-testid="draft-editor"]')).toBeNull();
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("a");
    await act(async () => root.unmount());
  });

  it("collapses its rail for the conversation page while the keyboard is up", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={sessions}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });
    state.active = true;
    state.mounted = true;
    state.layout = layout("agent", "a");
    state.imeDp = 261.5;
    useConsoleTabStore.getState().reset();
    await render();
    // Other tabs keep their rail: the keyboard behaves exactly as before there.
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();

    // THOR(bottom-keyboard): on the conversation page the keyboard leaves the dock ~85 dp of
    // screen; the rail would spend half of it, so it steps aside for the transcript.
    act(() => {
      useConsoleTabStore.getState().openConversation({
        serverId: "host",
        workspaceId: "ws",
        agentId: "b",
      });
    });
    await render();
    expect(node.querySelector('[data-testid="track-rail"]')).toBeNull();
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("b");

    // Closing the keyboard brings the rail back, on the same page.
    state.imeDp = 0;
    await render();
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();
    state.imeDp = 0;
    await act(async () => root.unmount());
  });

  it("aims the single editor at the lower conversation, then back at the upper tab", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={sessions}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });
    state.active = true;
    state.mounted = true;
    state.layout = layout("agent", "a");
    useConsoleTabStore.getState().reset();
    await render();
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("a");

    // P2-27: the lower conversation page owns the editor while it is open.
    act(() => {
      useConsoleTabStore.getState().openConversation({
        serverId: "host",
        workspaceId: "ws",
        agentId: "b",
      });
    });
    await render();
    expect(node.querySelectorAll('[data-testid="editor"]')).toHaveLength(1);
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("b");
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-placeholder")).toBe(
      i18n.t("composer.bottom.reply", { agent: "B" }),
    );

    // Leaving the page restores the upper-screen follow, with no second editor anywhere.
    act(() => {
      useConsoleTabStore.getState().closeConversation();
    });
    await render();
    expect(node.querySelectorAll('[data-testid="editor"]')).toHaveLength(1);
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("a");
    await act(async () => root.unmount());
  });
});
