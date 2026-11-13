/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());
const layout = vi.hoisted(() => ({ compact: false }));
vi.mock("@/constants/layout", () => ({
  useIsCompactFormFactor: () => layout.compact,
}));

vi.mock("@/plugins/registry", () => ({
  useInstalledPlugins: () => [
    {
      id: "linear",
      serverId: "host",
      locale: "en",
      i18n: { resolve: (value: string) => value },
      attachmentSources: [
        {
          id: "issues",
          title: "Attach issue",
          icon: { kind: "glyph", name: "circle" },
          searchPlaceholder: "Search issues",
          pickerTitle: "Issues",
        },
      ],
    },
  ],
}));

vi.mock("@/data/query", () => ({
  useFetchQuery: () => ({
    data: { items: [{ id: "issue-1", identifier: "ENG-1", title: "Fix it" }] },
    error: null,
    isFetching: false,
  }),
}));

// The picker's sheet is a native presentation the unit project renders nothing for; mark it so the
// test can tell the sheet from the desktop popover.
vi.mock("@/components/ui/isolated-bottom-sheet-modal", async () => {
  const { createElement } = await import("react");
  return {
    IsolatedBottomSheetModal: ({ children }: { children?: React.ReactNode }) =>
      createElement("div", { "data-testid": "plugin-picker-sheet" }, children),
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
  return {
    AdaptiveTextInput: () => createElement("input", { "data-testid": "sheet-search" }),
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
  default: { View: (props: { children?: React.ReactNode }) => props.children },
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

import { usePluginAttachmentPicker } from "./picker";

const anchorRef = { current: null };
const noop = () => {};

function PluginAttachmentProbe({ overlayCompactLayout }: { overlayCompactLayout?: boolean }) {
  const binding = usePluginAttachmentPicker({
    serverId: "host",
    client: null,
    connected: false,
    attachments: [],
    onChangeAttachments: () => {},
    anchorRef,
    overlayCompactLayout,
  });
  return (
    <div>
      <button
        type="button"
        data-testid="open-plugin-picker"
        onClick={binding.menuItems[0]?.onSelect ?? noop}
      />
      {binding.picker}
    </div>
  );
}

function openPicker(overlayCompactLayout?: boolean) {
  render(<PluginAttachmentProbe overlayCompactLayout={overlayCompactLayout} />);
  fireEvent.click(screen.getByTestId("open-plugin-picker"));
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  layout.compact = false;
});

describe("plugin attachment picker surface measure", () => {
  it("opens its search as a sheet when the composer's surface is compact", () => {
    openPicker(true);
    expect(screen.getByTestId("plugin-picker-sheet")).toBeTruthy();
    expect(screen.getByText("ENG-1 Fix it")).toBeTruthy();
  });

  it("stays on the desktop popover when the surface is wide", () => {
    layout.compact = true;
    openPicker(false);
    expect(screen.queryByTestId("plugin-picker-sheet")).toBeNull();
    // The desktop popover really is what drew the list.
    expect(screen.getByText("ENG-1 Fix it")).toBeTruthy();
  });

  it("falls back to the window form factor without a surface measure", () => {
    openPicker();
    expect(screen.queryByTestId("plugin-picker-sheet")).toBeNull();
    expect(screen.getByText("ENG-1 Fix it")).toBeTruthy();
  });
});
