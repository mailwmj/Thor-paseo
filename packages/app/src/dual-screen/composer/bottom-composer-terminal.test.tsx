/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeTerminalKeyInput } from "@getpaseo/protocol/terminal-key-input";
import {
  ComposerEditingSessions,
  ComposerEditingSessionsProvider,
} from "@/composer/editing-session";
import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";
import { terminalSurfaceInput } from "@/terminal/runtime/terminal-surface-input";

/** The terminal's line editor, driven the way the uncontrolled input reports a keystroke. */
const line = vi.hoisted(() => ({ onChangeText: null as null | ((text: string) => void) }));

const state = vi.hoisted(() => ({
  active: true,
  imeDp: 0,
  layout: undefined as unknown,
}));
vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
vi.mock("@/dual-screen/dual-screen-store", () => ({
  useDualActive: () => state.active,
  useDualSurfaceMounted: () => true,
  useBottomSurfaceMetrics: () => ({ widthDp: 538, heightDp: 468 }),
  useBottomImeInset: () => state.imeDp,
}));
vi.mock("@/dual-screen/shared/visible-workspace", () => ({
  useVisibleWorkspace: () => ({ ready: true, selection: { serverId: "host", workspaceId: "ws" } }),
}));
vi.mock("@/dual-screen/console", () => ({ ConsoleShell: () => null }));
vi.mock("./keyboard-shift", () => ({
  BottomKeyboardShiftProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/composer", () => ({ Composer: () => <div data-testid="chat-composer" /> }));
vi.mock("@/components/ui/text-input", async () => {
  const { forwardRef, useImperativeHandle } = await import("react");
  return {
    EditingTextInput: forwardRef(function EditingTextInputStub(
      props: { onChangeText?: (text: string) => void },
      ref,
    ) {
      line.onChangeText = props.onChangeText ?? null;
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
vi.mock("@/composer/draft/input-draft", () => ({ useAgentInputDraft: () => ({}) }));
vi.mock("@/composer/tracks", () => ({
  ComposerTrackBar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/composer/dock", () => ({
  ComposerDock: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/panels/agent-tracks", () => ({ AgentTracks: () => <div /> }));
vi.mock("@/subagents/parent", () => ({ useParentAgentId: () => null }));
vi.mock("@/panels/agent-panel", () => ({
  ActiveAgentComposer: ({ agentId }: { agentId: string }) => (
    <div data-testid="editor">{agentId}</div>
  ),
  DraftComposerSection: () => <div data-testid="draft-editor" />,
}));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (s: unknown) => unknown) =>
    selector({ sessions: { host: { agents: new Map([["a", { title: "A", cwd: "/a" }]]) } } }),
}));
vi.mock("@/stores/workspace-layout-store", () => {
  const store = (selector: (s: unknown) => unknown) =>
    selector({ layoutByWorkspace: { "host:ws": state.layout } });
  store.getState = () => ({});
  return { useWorkspaceLayoutStore: store, collectAllTabs, findPaneById };
});

vi.mock("./new-workspace-composer", () => ({ NewWorkspaceComposer: () => null }));

import { BottomComposerScreen } from "./bottom-composer";
import { useConsoleTabStore } from "@/dual-screen/console/console-tab-store";

function layout(
  target: { kind: "agent"; agentId: string } | { kind: "terminal"; terminalId: string },
) {
  const tabId =
    target.kind === "agent" ? `agent-${target.agentId}` : `terminal-${target.terminalId}`;
  return {
    root: {
      kind: "pane",
      pane: {
        id: "main",
        tabIds: [tabId],
        focusedTabId: tabId,
        tabs: [{ tabId, target, createdAt: 1 }],
      },
    },
    focusedPaneId: "main",
  } as WorkspaceLayout;
}

const sent: string[] = [];
let release: (() => void) | null = null;

describe("bottom composer routing to a terminal", () => {
  beforeEach(() => {
    sent.length = 0;
    line.onChangeText = null;
    state.imeDp = 0;
    useConsoleTabStore.getState().reset();
    release = terminalSurfaceInput.register(
      { serverId: "host", terminalId: "t" },
      {
        sendKey: (input) => sent.push(encodeTerminalKeyInput(input)),
        sendText: (text) => sent.push(text),
      },
    );
  });

  afterEach(() => {
    release?.();
    release = null;
  });

  it("gives a terminal tab its own keys and line, and an agent tab gets both back", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={new ComposerEditingSessions()}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });

    state.active = true;
    state.layout = layout({ kind: "terminal", terminalId: "t" });
    await render();
    expect(node.querySelector('[data-testid="terminal-special-keys"]')).not.toBeNull();
    expect(node.querySelector('[data-testid="terminal-line-input"]')).not.toBeNull();
    expect(node.querySelector('[data-testid="editor"]')).toBeNull();

    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-key-tab"]')!.click();
    });
    await act(async () => {
      line.onChangeText!("make test");
    });
    await act(async () => {
      node.querySelector<HTMLElement>('[data-testid="terminal-enter"]')!.click();
    });
    expect(sent).toEqual(["\t", "make test", "\r"]);

    // Choosing an agent tab hands the editor back to that agent: no keys, nothing to the terminal.
    state.layout = layout({ kind: "agent", agentId: "a" });
    await render();
    expect(node.querySelector('[data-testid="terminal-special-keys"]')).toBeNull();
    expect(node.querySelector('[data-testid="terminal-line-input"]')).toBeNull();
    expect(node.querySelector('[data-testid="editor"]')?.textContent).toBe("a");
    expect(sent).toEqual(["\t", "make test", "\r"]);

    await act(async () => root.unmount());
  });

  it("keeps the terminal composer while the lower layout changes, and sends nothing for it", async () => {
    const node = document.createElement("div");
    const root = createRoot(node);
    const render = async () =>
      act(async () => {
        root.render(
          <ComposerEditingSessionsProvider sessions={new ComposerEditingSessions()}>
            <BottomComposerScreen />
          </ComposerEditingSessionsProvider>,
        );
      });

    state.active = true;
    state.layout = layout({ kind: "terminal", terminalId: "t" });
    await render();
    state.imeDp = 261.5;
    await render();
    state.imeDp = 0;
    await render();
    expect(node.querySelector('[data-testid="terminal-special-keys"]')).not.toBeNull();
    expect(sent).toEqual([]);
    await act(async () => root.unmount());
  });
});
