/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());
const layout = vi.hoisted(() => ({ compact: false }));
vi.mock("@/constants/layout", () => ({
  useIsCompactFormFactor: () => layout.compact,
}));

// The sheet is a native presentation the unit project renders nothing for; mark it so the test can
// tell which branch the panel took.
vi.mock("@/components/ui/isolated-bottom-sheet-modal", async () => {
  const { createElement } = await import("react");
  return {
    IsolatedBottomSheetModal: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", { "data-testid": "track-sheet" }, children),
    SheetVisibleFrame: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
    useIsolatedBottomSheetVisibility: () => ({
      sheetRef: () => {},
      handleSheetChange: () => {},
      handleSheetDismiss: () => {},
    }),
  };
});

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  default: { View: (props: { children?: React.ReactNode }) => props.children },
  useAnimatedStyle: (factory: () => unknown) => factory(),
}));

vi.mock("@gorhom/bottom-sheet", async () => {
  const { createElement } = await import("react");
  return {
    BottomSheetHandle: () => null,
    BottomSheetScrollView: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
    useBottomSheetGestureHandlers: () => ({ handlePanGestureHandler: {} }),
    useBottomSheetModalInternal: () => ({
      hostName: "stub",
      containerLayoutState: { get: () => ({}) },
      mountSheet: () => {},
      unmountSheet: () => {},
      willUnmountSheet: () => {},
    }),
    BottomSheetModalInternalProvider: ({ children }: { children?: React.ReactNode }) => children,
    INITIAL_CONTAINER_LAYOUT: { height: 0, offset: { top: 0, bottom: 0, left: 0, right: 0 } },
  };
});

vi.mock("@/components/task-list-row", async () => {
  const { createElement } = await import("react");
  return {
    TaskListRow: ({ task }: { task: { text: string } }) => createElement("div", null, task.text),
  };
});

import { AgentTaskList } from ".";

const TASKS = [{ id: "1", text: "Ship the overlay", completed: false }];

function renderTasks(overlayCompactLayout?: boolean) {
  render(<AgentTaskList tasks={TASKS} overlayCompactLayout={overlayCompactLayout} />);
  fireEvent.click(screen.getByTestId("agent-task-list-header"));
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  layout.compact = false;
});

describe("task pill surface measure", () => {
  it("opens its panel as a sheet when the surface that owns it is compact", () => {
    renderTasks(true);
    expect(screen.getByTestId("track-sheet")).toBeTruthy();
    expect(screen.getByText("Ship the overlay")).toBeTruthy();
  });

  it("keeps the popover when the surface that owns it is wide", () => {
    layout.compact = true;
    renderTasks(false);
    expect(screen.queryByTestId("track-sheet")).toBeNull();
    expect(screen.getByText("Ship the overlay")).toBeTruthy();
  });

  it("falls back to the window form factor when the owner passes no measure", () => {
    renderTasks();
    expect(screen.queryByTestId("track-sheet")).toBeNull();
    expect(screen.getByText("Ship the overlay")).toBeTruthy();
  });
});
