/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

/**
 * The pill itself is tested where it decides its own presentation (`task-list/compact-layout`);
 * this checks the tracks that sit beside it hand the surface measure down at all.
 */
vi.mock("@/composer/tracks", async () => {
  const { createElement } = await import("react");
  return {
    ComposerTrackPill: ({
      testID,
      overlayCompactLayout,
    }: {
      testID: string;
      overlayCompactLayout?: boolean;
    }) =>
      createElement("div", {
        "data-testid": testID,
        "data-compact": String(overlayCompactLayout),
      }),
    ComposerTrackRow: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
    ComposerTrackActions: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
  };
});

// The lower surface never opens a sheet tab; this module's import graph is also what the unit
// project cannot parse, and the track only needs its hook.
vi.mock("@/screens/workspace/sheet-pane", () => ({
  useSheetPanePage: () => null,
}));

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { BackgroundWorkTrack } from "@/background-work";
import type { createHostBackgroundWorkModel } from "@/background-work";
import { BottomSubagentsTrack } from "@/subagents/track";
import type { SubagentRow } from "@/subagents/select";

const ROW: SubagentRow = {
  kind: "provider",
  id: "sub-1",
  parentAgentId: "agent-1",
  provider: "claude",
  title: "Explore",
  description: "Find the overlay paths",
  subtitle: null,
  status: "running",
  requiresAttention: false,
  createdAt: new Date(0),
};

const noop = () => {};
const noSheetTab = () => null;

function renderSubagents(overlayCompactLayout?: boolean) {
  render(
    <BottomSubagentsTrack
      serverId="host"
      rows={[ROW]}
      onOpenSubagent={noop}
      onOpenProviderSubagent={noop}
      sheetTabFor={noSheetTab}
      onArchiveSubagent={noop}
      overlayCompactLayout={overlayCompactLayout}
    />,
  );
  return screen.getByTestId("subagents-track-header");
}

const BACKGROUND_SNAPSHOT = { items: [], status: "ready" as const, stops: {} };
const noSubscribe = () => () => {};
// The store contract is a stable snapshot; a fresh object on every read loops the subscription.
const BACKGROUND_MODEL = {
  subscribe: noSubscribe,
  getSnapshot: () => BACKGROUND_SNAPSHOT,
} as unknown as ReturnType<typeof createHostBackgroundWorkModel>;

function renderBackgroundWork(overlayCompactLayout?: boolean) {
  const model = BACKGROUND_MODEL;
  render(
    <BackgroundWorkTrack model={model} count={1} overlayCompactLayout={overlayCompactLayout} />,
  );
  return screen.getByTestId("background-work");
}

describe("track surface measure", () => {
  it("hands the subagent track's measure to its pill", () => {
    expect(renderSubagents(true).getAttribute("data-compact")).toBe("true");
    cleanup();
    expect(renderSubagents(false).getAttribute("data-compact")).toBe("false");
    cleanup();
    // Omitted on the upper surface and in single-screen mode: the pill keeps the window breakpoint.
    expect(renderSubagents().getAttribute("data-compact")).toBe("undefined");
  });

  it("hands the background work track's measure to its pill", () => {
    expect(renderBackgroundWork(true).getAttribute("data-compact")).toBe("true");
    cleanup();
    expect(renderBackgroundWork(false).getAttribute("data-compact")).toBe("false");
    cleanup();
    expect(renderBackgroundWork().getAttribute("data-compact")).toBe("undefined");
  });
});
