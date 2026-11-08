/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());
const layout = vi.hoisted(() => ({ compact: false }));
vi.mock("@/constants/layout", () => ({
  useIsCompactFormFactor: () => layout.compact,
}));

vi.mock("@/components/ui/isolated-bottom-sheet-modal", async () => {
  const { createElement } = await import("react");
  return {
    IsolatedBottomSheetModal: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", { "data-testid": "compact-sheet" }, children),
    SheetVisibleFrame: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
    useIsolatedBottomSheetVisibility: () => ({
      sheetRef: () => {},
      handleSheetChange: () => {},
      handleSheetDismiss: () => {},
    }),
  };
});

vi.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetHandle: () => null,
  useBottomSheetGestureHandlers: () => ({ handlePanGestureHandler: {} }),
}));

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useAnimatedStyle: (factory: () => unknown) => factory(),
}));

import { AdaptiveModalSheet } from "./adaptive-modal-sheet";

const INSETS = { top: 0, right: 0, bottom: 0, left: 0 };
const HEADER = { title: "Choose" };
const noop = () => {};

beforeEach(() => {
  vi.stubGlobal("React", React);
  layout.compact = false;
});

function renderSheet(props: { isCompactLayout?: boolean; testID: string }) {
  return render(
    <SafeAreaInsetsContext.Provider value={INSETS}>
      <AdaptiveModalSheet
        visible
        onClose={noop}
        header={HEADER}
        testID={props.testID}
        isCompactLayout={props.isCompactLayout}
      >
        body
      </AdaptiveModalSheet>
    </SafeAreaInsetsContext.Provider>,
  );
}

describe("AdaptiveModalSheet compact override", () => {
  it("uses the compact sheet when the surface says it is compact", () => {
    renderSheet({ isCompactLayout: true, testID: "sheet" });
    expect(screen.getByTestId("compact-sheet")).toBeTruthy();
  });

  it("keeps the desktop branch when the surface says it is wide", () => {
    layout.compact = true;
    renderSheet({ isCompactLayout: false, testID: "sheet" });
    expect(screen.queryByTestId("compact-sheet")).toBeNull();
    expect(screen.getByTestId("sheet")).toBeTruthy();
  });

  it("falls back to the window form factor when no surface override is given", () => {
    renderSheet({ testID: "sheet" });
    expect(screen.queryByTestId("compact-sheet")).toBeNull();
    expect(screen.getByTestId("sheet")).toBeTruthy();
  });
});
