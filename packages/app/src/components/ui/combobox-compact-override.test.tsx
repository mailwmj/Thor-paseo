/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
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
      createElement("div", { "data-testid": "combobox-compact-sheet" }, children),
    SheetVisibleFrame: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
    useIsolatedBottomSheetVisibility: () => ({
      sheetRef: () => {},
      handleSheetChange: () => {},
      handleSheetDismiss: () => {},
    }),
  };
});

vi.mock("@/components/adaptive-modal-sheet", async () => {
  const { createElement } = await import("react");
  const AdaptiveTextInput = () => createElement("input", { "data-testid": "sheet-search" });
  return {
    AdaptiveTextInput,
    SheetHeaderView: ({ header }: { header: { title: string } }) =>
      createElement("div", null, header.title),
    InlineHeaderView: () => null,
  };
});

vi.mock("@floating-ui/react-native", () => ({
  flip: () => ({}),
  offset: () => ({}),
  shift: () => ({}),
  size: () => ({}),
  useFloating: () => ({
    refs: { setFloating: () => {}, setOffsetParent: () => {} },
    floatingStyles: {},
    update: () => {},
  }),
}));

vi.mock("react-native-reanimated", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  default: { View: (props: Record<string, unknown>) => props.children },
  FadeIn: {},
  FadeOut: {},
}));

vi.mock("@gorhom/bottom-sheet", async () => {
  const { createElement } = await import("react");
  return {
    BottomSheetScrollView: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", null, children),
  };
});

import { Combobox } from "./combobox";

const OPTIONS = [{ id: "a", label: "A" }];
const anchorRef = { current: null };
const noop = () => {};

function renderCombobox(isCompactLayout?: boolean) {
  return render(
    <Combobox
      options={OPTIONS}
      value="a"
      onSelect={noop}
      open
      onOpenChange={noop}
      anchorRef={anchorRef}
      isCompactLayout={isCompactLayout}
    />,
  );
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  layout.compact = false;
});

describe("Combobox compact override", () => {
  it("presents the compact sheet on a surface that is compact", () => {
    renderCombobox(true);
    expect(screen.getByTestId("combobox-compact-sheet")).toBeTruthy();
  });

  it("stays on the desktop popover on a wide surface", () => {
    layout.compact = true;
    renderCombobox(false);
    expect(screen.queryByTestId("combobox-compact-sheet")).toBeNull();
  });

  it("falls back to the window form factor without an override", () => {
    renderCombobox();
    expect(screen.queryByTestId("combobox-compact-sheet")).toBeNull();
  });
});
