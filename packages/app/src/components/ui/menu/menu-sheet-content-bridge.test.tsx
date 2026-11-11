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
import { FocusScrollRegionProvider } from "@/components/ui/focus-scroll-region";
import { dispatchTopOverlayKeyDown, getTopOverlayKeys, hasActiveOverlay } from "@/keyboard";
import type { KeyboardInputEvent } from "@/keyboard";
import { MenuRoot } from "./menu-root";
import { MenuItem } from "./menu-item";
import { MenuSurface } from "./menu-surface";

/** A row that only has to be pressable; this suite never activates it. */
const NOOP = () => {};

/** Module scope: the region a lower screen puts around a sheet's content, with a stable identity. */
const THOR_SHEET_BRIDGE: SheetContentBridge = (_active, node) => (
  <FocusScrollRegionProvider>{node}</FocusScrollRegionProvider>
);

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

/**
 * THOR(ux-11): everything the lower screen needs from a menu sheet is gated on the focus-scroll
 * region it puts around the sheet's content (`components/ui/focus-scroll-region.tsx`). Without one
 * — the upper screen, the web build, the dual switch off — the sheet has to behave exactly as it
 * did before the card: no overlay registration, no content wrapper.
 */
describe("MenuSurface's sheet, gated on the lower screen's region", () => {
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

  /** The event the pad's B turns into (`dismissOverlay` in `keys/thor-key-host.tsx`). */
  function escapeEvent(): KeyboardInputEvent {
    return {
      key: "Escape",
      code: "Escape",
      altKey: false,
      ctrlKey: false,
      metaKey: false,
      shiftKey: false,
      repeat: false,
      isComposing: false,
      preventDefault: () => {},
      stopPropagation: () => {},
    };
  }

  /** How many elements sit between the row and the test's own container. */
  function rowDepth(row: Element): number {
    let depth = 0;
    let current = row.parentElement;
    while (current) {
      depth += 1;
      current = current.parentElement;
    }
    return depth;
  }

  function renderSheet(options: { region: boolean; onOpenChange?: (open: boolean) => void }) {
    const bridge: SheetContentBridge | null = options.region ? THOR_SHEET_BRIDGE : null;
    act(() => {
      root?.render(
        <MenuRoot compactMode="sheet" defaultOpen onOpenChange={options.onOpenChange}>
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
    const row = container?.querySelector('[data-testid="row-archive"]');
    if (!row) throw new Error("the sheet did not render its row");
    return row;
  }

  it("registers no overlay key and adds no wrapper without a region", () => {
    const plainRow = renderSheet({ region: false });
    const plainDepth = rowDepth(plainRow);
    expect(hasActiveOverlay()).toBe(false);

    act(() => {
      root?.unmount();
    });
    root = createRoot(container!);

    const regionRow = renderSheet({ region: true });
    expect(hasActiveOverlay()).toBe(true);
    // Exactly the content wrapper the reveal needs, and nothing else.
    expect(rowDepth(regionRow)).toBe(plainDepth + 1);
  });

  it("does not take the Escape key without a region", () => {
    renderSheet({ region: false });

    expect(getTopOverlayKeys()).not.toContain("Escape");
  });

  it("closes the sheet on the pad's B where the lower screen provided a region", () => {
    const onOpenChange = vi.fn();
    renderSheet({ region: true, onOpenChange });

    act(() => {
      dispatchTopOverlayKeyDown(escapeEvent());
    });

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
