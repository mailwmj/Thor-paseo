/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The lower surface is native and draws its menus as sheets; the sheet itself is a native panel, so
// this suite applies the content bridge the way the panel does and checks what a caller gets.
vi.mock("@/constants/platform", () => ({ isNative: true, isWeb: false }));
vi.mock("@/components/ui/floating-panel-portal", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/ui/floating-panel-portal")>();
  return { ...actual, useFloatingPanelLowerSurface: () => true };
});
vi.mock("@/components/ui/isolated-bottom-sheet-modal", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/components/ui/isolated-bottom-sheet-modal")>();
  return {
    ...actual,
    IsolatedBottomSheetModal: ({
      children,
      contextBridge,
    }: {
      children?: React.ReactNode;
      contextBridge: ((node: React.ReactNode) => React.ReactNode) | null;
    }) => (contextBridge ? contextBridge(children) : children),
    useIsolatedBottomSheetVisibility: () => ({
      sheetRef: { current: null },
      handleSheetChange: () => {},
      handleSheetDismiss: () => {},
    }),
  };
});
vi.mock("@/components/adaptive-modal-sheet", () => ({
  FULL_SHEET_SNAP_POINTS: [],
  SheetBackground: () => null,
  SheetHandle: () => null,
}));
vi.mock("@gorhom/bottom-sheet", () => ({
  BottomSheetScrollView: ({ children }: { children?: React.ReactNode }) => children,
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import {
  SheetContentBridgeProvider,
  type SheetContentBridge,
} from "@/components/ui/sheet-content-bridge";
import { MenuRoot } from "./menu-root";
import { MenuItem } from "./menu-item";
import { MenuSurface } from "./menu-surface";

/** A row that only has to be pressable; this suite never activates it. */
const NOOP = () => {};

/**
 * THOR(ux-11): the menu engine renders a sheet's content on the far side of `@gorhom/portal`, so
 * whatever the caller needs inside it has to be applied there. The lower screen hands over its
 * gamepad cursor that way; every other surface leaves the bridge unset.
 */
describe("MenuSurface's sheet content bridge", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  function renderSheet(bridge: SheetContentBridge | null) {
    act(() => {
      root?.render(
        <MenuRoot compactMode="sheet" defaultOpen>
          <SheetContentBridgeProvider bridge={bridge}>
            <MenuSurface sheetTitle="Workspace">
              <MenuItem onSelect={NOOP} testID="row-archive">
                Archive
              </MenuItem>
            </MenuSurface>
          </SheetContentBridgeProvider>
        </MenuRoot>,
      );
    });
  }

  it("wraps the content the caller asked for, with the sheet's open state", () => {
    const bridge = vi.fn<SheetContentBridge>((_active, node) => (
      <div data-testid="bridged">{node}</div>
    ));
    renderSheet(bridge);

    expect(bridge).toHaveBeenCalledTimes(1);
    expect(bridge.mock.calls[0][0]).toBe(true);
    expect(
      container
        ?.querySelector('[data-testid="bridged"]')
        ?.querySelector('[data-testid="row-archive"]'),
    ).not.toBeNull();
  });

  it("draws the sheet unchanged when no bridge is registered", () => {
    renderSheet(null);

    expect(container?.querySelector('[data-testid="bridged"]')).toBeNull();
    expect(container?.querySelector('[data-testid="row-archive"]')).not.toBeNull();
    expect(container?.textContent).toContain("Archive");
  });

  it("draws a menu page's own content through the same bridge", () => {
    const bridge = vi.fn<SheetContentBridge>((_active, node) => (
      <div data-testid="bridged">{node}</div>
    ));
    act(() => {
      root?.render(
        <MenuRoot compactMode="sheet" defaultOpen>
          <SheetContentBridgeProvider bridge={bridge}>
            <MenuSurface
              sheetTitle="Workspace"
              pages={[{ id: "labels", title: "Labels", content: <Text>No labels</Text> }]}
            >
              <MenuItem onSelect={NOOP} testID="row-archive">
                Archive
              </MenuItem>
            </MenuSurface>
          </SheetContentBridgeProvider>
        </MenuRoot>,
      );
    });

    expect(bridge).toHaveBeenCalled();
    expect(container?.textContent).toContain("Archive");
  });
});
