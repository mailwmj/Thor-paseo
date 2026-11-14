/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * THOR(p2-33b): the right stick moves the menu that is up, and the sheet's own scroll view is the
 * only thing that can move it. jsdom has no sheets and no layout, so this suite stands a fake
 * scroll view in for `@gorhom/bottom-sheet`'s and hands the sheet the numbers the device would.
 */
const sheetProps = vi.hoisted(() => ({
  current: null as {
    onLayout?: (event: LayoutChangeEvent) => void;
    onContentSizeChange?: (width: number, height: number) => void;
    onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  } | null,
}));

const scrollTargets = vi.hoisted(() => [] as number[]);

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
  BottomSheetScrollView: React.forwardRef(function FakeSheetScrollView(
    props: {
      children?: React.ReactNode;
      onLayout?: (event: LayoutChangeEvent) => void;
      onContentSizeChange?: (width: number, height: number) => void;
      onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
    },
    ref: React.Ref<unknown>,
  ) {
    sheetProps.current = props;
    React.useImperativeHandle(ref, () => ({
      scrollTo: ({ y }: { y: number }) => scrollTargets.push(y),
    }));
    return props.children;
  }),
}));

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import {
  SheetContentBridgeProvider,
  type SheetContentBridge,
} from "@/components/ui/sheet-content-bridge";
import {
  FocusScrollRegionProvider,
  useFocusScrollRegion,
  type FocusScrollRegion,
} from "@/components/ui/focus-scroll-region";
import { MenuRoot } from "./menu-root";
import { MenuItem } from "./menu-item";
import { MenuSurface } from "./menu-surface";

const NOOP = () => {};

/** The region the lower screen puts around a sheet's content, and a way to read what it published. */
let published: React.RefObject<FocusScrollRegion | null> | null = null;

function RegionProbe() {
  published = useFocusScrollRegion();
  return null;
}

const BRIDGE: SheetContentBridge = (_active, node) => (
  <FocusScrollRegionProvider>
    {node}
    <RegionProbe />
  </FocusScrollRegionProvider>
);

describe("one stick step through the menu sheet (card P2-33b)", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    sheetProps.current = null;
    scrollTargets.length = 0;
    published = null;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    // jsdom measures nothing: the sheet reads its content's window position through the view it
    // drew, which is the one number the box needs from the platform.
    Object.assign(HTMLElement.prototype, {
      measureInWindow: (callback: (x: number, y: number, w: number, h: number) => void) =>
        callback(0, 100, 0, 0),
    });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    container?.remove();
    container = null;
    root = null;
  });

  /** The sheet laid out over 1000dp of rows in a 400dp box, scrolled to its top. */
  function laidOut() {
    act(() => {
      root?.render(
        <MenuRoot compactMode="sheet" defaultOpen>
          <SheetContentBridgeProvider bridge={BRIDGE}>
            <MenuSurface sheetTitle="Workspace">
              <MenuItem onSelect={NOOP} testID="row-archive">
                Archive
              </MenuItem>
            </MenuSurface>
          </SheetContentBridgeProvider>
        </MenuRoot>,
      );
    });
    const sheet = sheetProps.current;
    if (!sheet?.onLayout || !sheet.onContentSizeChange) {
      throw new Error("the sheet did not publish its scroll events");
    }
    const { onLayout, onContentSizeChange } = sheet;
    act(() => {
      // The band the sheet shows and the height of the rows in it, as the platform would report.
      onLayout({
        nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 400 } },
      } as unknown as LayoutChangeEvent);
      onContentSizeChange(0, 1000);
    });
    return sheet;
  }

  it("stops counting at the content's end, so the first step back moves", () => {
    laidOut();
    const scrollBy = published?.current?.scrollBy;
    if (!scrollBy) throw new Error("the sheet did not publish its steps");

    for (let frame = 0; frame < 20; frame += 1) {
      act(() => {
        scrollBy(40);
      });
    }

    // The last offset the sheet can show is 1000 - 400; nothing above it was ever asked for.
    expect(Math.max(...scrollTargets)).toBe(600);

    act(() => {
      scrollBy(-40);
    });

    expect(scrollTargets.at(-1)).toBe(560);
  });
});
