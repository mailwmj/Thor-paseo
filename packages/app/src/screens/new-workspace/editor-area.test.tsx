/** @vitest-environment jsdom */
/**
 * THOR(p2-31) item 2: the "New workspace" route draws no editor on the dual-screen top screen.
 *
 * P2-UX.md §3a-5 makes a new agent a draft tab whose editor is the lower screen's composer, so the top
 * screen keeps the setup fields and the action that creates the workspace, and nothing to type in.
 * Single-screen keeps upstream's composer — the branch the screen renders is this component.
 */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NewWorkspaceEditorArea } from "./editor-area";

afterEach(cleanup);

function renderArea(dualTop: boolean) {
  return render(
    <NewWorkspaceEditorArea
      dualTop={dualTop}
      createLabel="Create"
      pending={false}
      createTestID="new-workspace-dual-create"
      onCreate={vi.fn()}
    >
      <div data-testid="upstream-composer" />
    </NewWorkspaceEditorArea>,
  );
}

describe("NewWorkspaceEditorArea", () => {
  it("draws no composer on the dual-screen top screen", () => {
    renderArea(true);
    expect(screen.queryByTestId("upstream-composer")).toBeNull();
    // The way to create the workspace is still there; the first instruction is typed below it.
    expect(screen.getByTestId("new-workspace-dual-create")).toBeTruthy();
  });

  it("draws upstream's composer when the switch is off or the screen is single", () => {
    renderArea(false);
    expect(screen.getByTestId("upstream-composer")).toBeTruthy();
    expect(screen.queryByTestId("new-workspace-dual-create")).toBeNull();
  });
});
