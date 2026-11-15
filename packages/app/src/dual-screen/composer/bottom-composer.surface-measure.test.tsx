/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ComposerEditingSessions,
  ComposerEditingSessionsProvider,
} from "@/composer/editing-session";
import {
  collectAllTabs,
  findPaneById,
  type WorkspaceLayout,
} from "@/stores/workspace-layout-actions";

/**
 * The link above the overlay primitives: the lower surface's own measurement — not the shared
 * window breakpoint — is what the track rail and the composer hand down. The panels themselves are
 * covered by `task-list/compact-layout`, `track-compact-layout` and the picker test.
 */
const state = vi.hoisted(() => ({
  widthDp: 538,
  tracksOverlayCompact: undefined as boolean | undefined,
  tracksLayoutCompact: undefined as boolean | undefined,
  composerCompact: undefined as boolean | undefined,
  composerSurfaceHeight: undefined as number | undefined,
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

// The shared window breakpoint reports the upper display; these tests keep it wide on purpose.
vi.mock("@/constants/layout", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useIsCompactFormFactor: () => false,
}));

vi.mock("@/dual-screen/dual-screen-store", () => ({
  useDualActive: () => true,
  useDualSurfaceMounted: () => true,
  useBottomSurfaceMetrics: () => ({ widthDp: state.widthDp, heightDp: 800 }),
  useBottomImeInset: () => 0,
}));
vi.mock("@/dual-screen/shared/visible-workspace", () => ({
  useVisibleWorkspace: () => ({ ready: true, selection: { serverId: "host", workspaceId: "ws" } }),
}));
vi.mock("@/dual-screen/console", () => ({ ConsoleShell: () => <div>console</div> }));
vi.mock("./keyboard-shift", () => ({
  BottomKeyboardShiftProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/composer/tracks", () => ({
  ComposerTrackBar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/composer/dock", () => ({
  ComposerDock: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/composer", () => ({
  Composer: ({ isCompactLayout }: { isCompactLayout?: boolean }) => {
    state.composerCompact = isCompactLayout;
    return <div data-testid="disabled-composer" />;
  },
}));
vi.mock("@/composer/draft/input-draft", () => ({ useAgentInputDraft: () => ({}) }));
vi.mock("@/panels/agent-tracks", () => ({
  AgentTracks: ({
    compactLayout,
    overlayCompactLayout,
    isBottomSurface,
  }: {
    compactLayout?: boolean;
    overlayCompactLayout?: boolean;
    isBottomSurface?: boolean;
  }) => {
    state.tracksLayoutCompact = compactLayout;
    state.tracksOverlayCompact = overlayCompactLayout;
    return <div data-testid="agent-tracks" data-bottom={String(isBottomSurface)} />;
  },
}));
vi.mock("@/panels/agent-panel", () => ({
  ActiveAgentComposer: ({
    compactLayout,
    surfaceHeight,
  }: {
    compactLayout?: boolean;
    surfaceHeight?: number;
  }) => {
    state.composerCompact = compactLayout;
    state.composerSurfaceHeight = surfaceHeight;
    return <div data-testid="active-composer" />;
  },
  DraftComposerSection: ({ compactLayout }: { compactLayout?: boolean }) => {
    state.composerCompact = compactLayout;
    return <div data-testid="draft-composer" />;
  },
}));
vi.mock("@/subagents/parent", () => ({ useParentAgentId: () => null }));
vi.mock("@/stores/session-store", () => ({
  useSessionStore: (selector: (s: unknown) => unknown) =>
    selector({
      sessions: { host: { agents: new Map([["a", { title: "A", cwd: "/a" }]]) } },
    }),
}));
vi.mock("@/stores/workspace-layout-store", () => {
  const store = (selector: (s: unknown) => unknown) =>
    selector({ layoutByWorkspace: { "host:ws": AGENT_LAYOUT } });
  store.getState = () => ({});
  return { useWorkspaceLayoutStore: store, collectAllTabs, findPaneById };
});

vi.mock("./new-workspace-composer", () => ({ NewWorkspaceComposer: () => null }));

import { BottomComposerScreen } from "./bottom-composer";

const AGENT_LAYOUT = {
  root: {
    kind: "pane",
    pane: {
      id: "main",
      tabIds: ["a"],
      focusedTabId: "a",
      tabs: [
        {
          tabId: "a",
          target: { kind: "agent", agentId: "a" },
          createdAt: 1,
        },
      ],
    },
  },
  focusedPaneId: "main",
} as WorkspaceLayout;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

async function renderScreen() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  const sessions = new ComposerEditingSessions();
  await act(async () => {
    root!.render(
      <ComposerEditingSessionsProvider sessions={sessions}>
        <BottomComposerScreen />
      </ComposerEditingSessionsProvider>,
    );
  });
}

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe("lower surface measure", () => {
  it("gives a 538dp surface the compact layout and sheet panels", async () => {
    state.widthDp = 538;
    state.tracksLayoutCompact = undefined;
    state.tracksOverlayCompact = undefined;
    state.composerCompact = undefined;

    await renderScreen();

    // The window breakpoint says wide; the rail takes the 538dp surface's own measure instead.
    expect(state.tracksLayoutCompact).toBe(true);
    expect(state.tracksOverlayCompact).toBe(true);
    expect(state.composerCompact).toBe(true);
    expect(state.composerSurfaceHeight).toBe(800);
  });

  it("keeps the panels' sheet at 620dp while the composer takes the wide layout", async () => {
    // The lower surface can measure past the 600dp breakpoint: its overlays still have to be
    // sheets (a Modal here lands on the upper display), while its layout is genuinely wide.
    state.widthDp = 620;
    state.tracksLayoutCompact = undefined;
    state.tracksOverlayCompact = undefined;
    state.composerCompact = undefined;

    await renderScreen();

    expect(state.tracksLayoutCompact).toBe(false);
    expect(state.tracksOverlayCompact).toBe(true);
    expect(state.composerCompact).toBe(false);
  });
});
