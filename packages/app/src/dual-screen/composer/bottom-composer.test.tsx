/** @vitest-environment jsdom */
import React, { act, useCallback, useEffect } from "react";
import { i18n } from "@/i18n/i18next";
import { COMPOSER_PILL_MIN_HEIGHT, resolveComposerPillClearance } from "@/composer/pill-styles";
import { THOR_BOTTOM } from "@/dual-screen/shared/thor-ui";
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
  dockBottomSpacing: undefined as number | undefined,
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
  // THOR(ux-v2): the rail sizes itself from what the bar reports. jsdom has no layout pass, so the
  // mock reports the pill row's own height instead of measuring it.
  ComposerTrackBar: ({
    children,
    onContentLayout,
  }: {
    children: React.ReactNode;
    onContentLayout?: (height: number) => void;
  }) => {
    useEffect(() => {
      onContentLayout?.(COMPOSER_PILL_MIN_HEIGHT);
    }, [onContentLayout]);
    return <div>{children}</div>;
  },
}));
vi.mock("@/composer/dock", () => ({
  ComposerDock: ({
    children,
    bottomSpacing,
  }: {
    children: React.ReactNode;
    bottomSpacing?: number;
  }) => {
    state.dockBottomSpacing = bottomSpacing;
    return <div>{children}</div>;
  },
}));
vi.mock("@/composer", () => ({
  // Renders whatever the read-only surface is told to show, which is how the empty state's label
  // reaches the screen (UX-v2 card T-03).
  Composer: ({ textSource }: { textSource: { getSnapshot: () => string } }) => (
    <div data-testid="disabled">{textSource.getSnapshot()}</div>
  ),
}));
vi.mock("@/composer/draft/input-draft", () => ({ useAgentInputDraft: () => ({}) }));
vi.mock("@/components/ui/text-input", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    EditingTextInput: forwardRef(function EditingTextInputStub(_props: unknown, ref) {
      useImperativeHandle(ref, () => ({
        focus: () => {},
        getText: () => "",
        replaceText: () => {},
        reset: () => {},
      }));
      return <div data-testid="terminal-line-input" />;
    }),
  };
});
vi.mock("@/panels/agent-tracks", () => ({
  // Forwards the content height the way the real `AgentTracks` forwards it to its `ComposerTrackBar`;
  // jsdom has no layout pass, so the height is stated instead of measured.
  AgentTracks: ({
    trailingContent,
    parentAgentId,
    onTrackContentLayout,
  }: {
    trailingContent: React.ReactNode;
    parentAgentId: string | null;
    onTrackContentLayout?: (height: number) => void;
  }) => {
    useEffect(() => {
      onTrackContentLayout?.(COMPOSER_PILL_MIN_HEIGHT);
    }, [onTrackContentLayout]);
    return (
      <div data-testid="tracks" data-parent={parentAgentId ?? ""}>
        {trailingContent}
      </div>
    );
  },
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
    singleLine,
    collapseWhenIdle,
  }: {
    agentId: string;
    placeholder: string;
    onSendStart: import("@/composer/submit").ComposerSendFeedback;
    editingSession: import("@/composer/editing-session").ComposerEditingSession;
    singleLine?: boolean;
    collapseWhenIdle?: boolean;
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
      <div
        data-testid="editor"
        data-placeholder={placeholder}
        data-single-line={singleLine ? "yes" : "no"}
        data-collapse-idle={collapseWhenIdle ? "yes" : "no"}
        onClick={send}
      >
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

vi.mock("./new-workspace-composer", () => ({
  NewWorkspaceComposer: () => <div data-testid="new-workspace-composer" />,
}));

import { BottomComposerScreen, subpageHidesDock, COMPOSER_FOCUS_ID } from "./bottom-composer";
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { bottomSurfaceFocus } from "@/composer/bottom-surface-focus";
import { usePaneContext } from "@/panels/pane-context";
import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";
import { thorFocus } from "@/dual-screen/focus/focus-store";
import { useBottomApprovalStore } from "@/dual-screen/console/approval/bottom-approval-store";
import type { ApprovalQueueItem } from "@/dual-screen/console/approval/approval-takeover-model";

/** A question card on agent "a", fresh per publish so the store's identity check lets it through. */
function requestCard(): ApprovalQueueItem {
  return {
    key: "perm-card-dock",
    serverId: "host",
    agentId: "a",
    workspaceId: "ws",
    permission: {
      key: "perm-card-dock",
      agentId: "a",
      request: {
        id: "req-card-dock",
        provider: "claude",
        name: "AskUserQuestion",
        kind: "question",
        input: {
          questions: [
            {
              question: "Which component?",
              header: "Component",
              options: [{ label: "Console" }, { label: "Explorer" }],
              multiSelect: false,
            },
          ],
        },
      },
    },
    projectName: "P",
    agentName: "A",
    title: "Ask",
  };
}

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
    // With a pill on the rail the rail reserves its filled height (UX-v2 card T-02).
    const rail = node.querySelector<HTMLElement>('[data-testid="track-rail"]')!;
    expect(parseFloat(rail.style.height)).toBe(THOR_BOTTOM.trackRailHeightFilled);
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
    // Card R1-12: a terminal tab gets the line editor, not the chat composer's box.
    expect(node.querySelector('[data-testid="terminal-line-input"]')).not.toBeNull();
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

  it("asks the dock to sit 8dp from the screen edge, for every recipient state", async () => {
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
    // UX-v2 R1-07: the dock's own spacing is what every page gains those 8dp from, so the value
    // the screen hands down is the one thing worth pinning here.
    state.layout = layout("agent", "a");
    await render();
    expect(state.dockBottomSpacing).toBe(THOR_BOTTOM.dockBottomSpacing);
    state.layout = undefined;
    await render();
    expect(state.dockBottomSpacing).toBe(THOR_BOTTOM.dockBottomSpacing);
    await act(async () => root.unmount());
  });

  // Card R1-11: the Git page lists the changed files itself, next to the same "+31 −2" the rail's
  // pill shows, and the pill costs the list a row and a half.
  it("drops its rail on the Git page and brings it back on the next page", async () => {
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
    state.imeDp = 0;
    state.layout = layout("agent", "a");
    useConsoleTabStore.getState().reset();
    await render();
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();

    act(() => {
      useConsoleTabStore.getState().openMoreSubpage("git");
    });
    await render();
    // R-02 keeps the whole dock off this page; X brings it back and the rail stays away for R1-11.
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();
    await act(async () => {
      bottomSurfaceFocus.focus();
    });
    expect(node.querySelector('[data-testid="track-rail"]')).toBeNull();
    expect(node.querySelector('[data-testid="editor"]')).not.toBeNull();

    // Another subpage under "更多" keeps the rail: only Git duplicates its contents.
    act(() => {
      useConsoleTabStore.getState().setMoreSubpage("files");
    });
    await render();
    await act(async () => {
      bottomSurfaceFocus.focus();
    });
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();
    await act(async () => root.unmount());
  });

  // Card R-02: a "more" subpage is a full page. The dock and its rail are not rendered at all, X
  // brings them back from the bottom, and B's keyboard close puts them away again.
  it("gives a more subpage the whole screen and takes the dock back on X", async () => {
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
    state.imeDp = 0;
    state.shellMounts = 0;
    useConsoleTabStore.getState().reset();
    state.layout = layout("agent", "a");
    await render();
    expect(node.querySelector('[data-testid="editor"]')).not.toBeNull();

    act(() => useConsoleTabStore.getState().openMoreSubpage("files"));
    await render();
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();
    expect(node.querySelector('[data-testid="track-rail"]')).toBeNull();
    // The page above it keeps its place: the shell is not remounted by the dock leaving.
    expect(state.shellMounts).toBe(1);

    // X, through the key table's own "focus input" entry point.
    await act(async () => {
      bottomSurfaceFocus.focus();
    });
    expect(node.querySelector('[data-testid="editor"]')).not.toBeNull();

    // The keyboard comes up on that focus, and B closes it: the dock steps aside again.
    state.imeDp = 261.5;
    await render();
    expect(node.querySelector('[data-testid="editor"]')).not.toBeNull();
    state.imeDp = 0;
    await render();
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();

    // Leaving the page restores the dock for every other page.
    act(() => useConsoleTabStore.getState().setMoreSubpage(null));
    await render();
    expect(node.querySelector('[data-testid="editor"]')).not.toBeNull();
    await act(async () => root.unmount());
  });

  it("names exactly the pages more-tab draws as the dockerless ones", () => {
    for (const page of ["files", "git", "hosts", "history", "schedules"] as const) {
      expect(subpageHidesDock(page)).toBe(true);
    }
    for (const page of [null, "search", "settings"] as const) {
      expect(subpageHidesDock(page)).toBe(false);
    }
  });

  // THOR(compact-actions): a request card owns the page, so the dock is one line tall — no rail,
  // no toolbar row — and the editor that is left still takes the draft.
  it("takes the dock down to one line while a request card owns the page", async () => {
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
    state.imeDp = 0;
    state.layout = layout("agent", "a");
    state.text = "";
    useConsoleTabStore.getState().reset();
    useBottomApprovalStore.getState().publish(null);
    await render();
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-single-line")).toBe(
      "no",
    );
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();

    act(() => {
      useBottomApprovalStore.getState().publish({ item: requestCard(), position: 1, total: 1 });
    });
    await render();
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-single-line")).toBe(
      "yes",
    );
    expect(node.querySelector('[data-testid="track-rail"]')).toBeNull();
    // The one editor is still the draft's: a command from the upper screen still lands in it.
    sessions
      .get("host:ws", "a", JSON.stringify({ kind: "agent", agentId: "a" }), "chat")
      .insertCommand("/review");
    expect(state.text).toBe("/review ");

    // The card is answered: the rail and the full composer come back.
    act(() => useBottomApprovalStore.getState().publish(null));
    await render();
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-single-line")).toBe(
      "no",
    );
    expect(node.querySelector('[data-testid="track-rail"]')).not.toBeNull();
    await act(async () => root.unmount());
  });

  // Card R-01: an untouched dock rests as one line; the editor decides the rest (focus, text,
  // attachment), so what this surface owes is asking for the resting shape.
  it("asks the agent editor to rest as one line, and the terminal's own editor to nothing", async () => {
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
    state.imeDp = 0;
    useConsoleTabStore.getState().reset();
    state.layout = layout("agent", "a");
    await render();
    expect(node.querySelector('[data-testid="editor"]')?.getAttribute("data-collapse-idle")).toBe(
      "yes",
    );
    // The terminal editor is already one line of its own (card R1-12); it does not take the chat
    // composer's shape on top of that.
    state.layout = layout("terminal", "t");
    await render();
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();
    expect(node.querySelector('[data-testid="terminal-line-input"]')).not.toBeNull();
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

  it("is a cursor stop on a conversation page and not on a tab page (P2-30)", async () => {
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
    thorFocus.reset();
    await render();

    // A tab page: the dock is a touch target, so the cross has nothing to land on down here.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBeNull();

    act(() => {
      useConsoleTabStore.getState().openConversation({
        serverId: "host",
        workspaceId: "ws",
        agentId: "b",
      });
    });
    await render();

    // A conversation page: the dock is where the cursor arrives, and A on it raises the keyboard.
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe(COMPOSER_FOCUS_ID);
    await act(async () => root.unmount());
    useConsoleTabStore.getState().reset();
    thorFocus.reset();
  });

  it("targets the new workspace draft even without an upper workspace tab", async () => {
    const sessions = new ComposerEditingSessions();
    const node = document.createElement("div");
    const root = createRoot(node);
    state.active = true;
    state.mounted = true;
    state.layout = undefined;
    useConsoleTabStore.getState().reset();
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
    await act(async () =>
      root.render(
        <ComposerEditingSessionsProvider sessions={sessions}>
          <BottomComposerScreen />
        </ComposerEditingSessionsProvider>,
      ),
    );
    expect(node.querySelector('[data-testid="new-workspace-composer"]')).not.toBeNull();
    expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).toBeNull();
    await act(async () => root.unmount());
    useConsoleTabStore.getState().reset();
  });

  it("names the missing recipient in the read-only composer instead of leaving it blank", async () => {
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
    // No tab to reply to: this is the empty dock, not an agent's composer.
    state.layout = undefined;
    await render();

    expect(node.querySelector('[data-testid="bottom-composer-disabled"]')).not.toBeNull();
    // Before T-03 this surface was an empty dotted box.
    expect(node.textContent).toContain(i18n.t("composer.bottom.noTarget"));
    await act(async () => root.unmount());
  });
});
