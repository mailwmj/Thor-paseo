/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Text } from "react-native";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { useFocusSlot, wrapFocusSlot } from "@/components/ui/focus-slot";
import { FloatingPanelPortalHostNameProvider } from "@/components/ui/floating-panel-portal";
import { usePublishFocusScrollRegion } from "@/components/ui/focus-scroll-region";
import type { FocusScrollRow } from "@/components/ui/focus-scroll";
import { thorFocus } from "../focus/focus-store";
import { lowerScroll } from "../keys/lower-scroll";
import { useLowerScrollSink } from "../keys/lower-scroll-sink";
import { ThorMenuSheetFocus } from "./menu-sheet-focus";

/** One menu row as `MenuItem` draws it: the row registers through whatever slot the surface gave. */
function SlotRow({
  id,
  label,
  onActivate,
  disabled,
}: {
  id: string;
  label: string;
  onActivate: () => void;
  disabled?: boolean;
}) {
  const slot = useFocusSlot();
  return (
    <>
      {wrapFocusSlot(slot, { id, onActivate, disabled }, <Text testID={`row-${id}`}>{label}</Text>)}
    </>
  );
}

/** Three rows, the last one disabled — the shape of a menu page with one unreachable action. */
function renderMenu(
  root: Root,
  handlers: { first: () => void; second: () => void },
  active = true,
) {
  act(() => {
    root.render(
      <ThorMenuSheetFocus active={active}>
        <SlotRow id="row-1" label="Copy path" onActivate={handlers.first} />
        <SlotRow id="row-2" label="Archive" onActivate={handlers.second} />
        <SlotRow id="row-3" label="Labels" onActivate={handlers.second} disabled />
      </ThorMenuSheetFocus>,
    );
  });
}

/** A measured page row, so the cursor is already showing when the menu opens (the pad's path). */
function showPageCursor() {
  act(() => {
    thorFocus.register("page-row", {
      group: "content",
      trapId: null,
      radius: 8,
      onActivate: () => {},
      onFocus: () => {},
      scrollIntoView: () => {},
    });
    thorFocus.setRect("page-row", { x: 0, y: 0, width: 300, height: 64 });
    thorFocus.move("down");
  });
  expect(thorFocus.getSnapshot().focusedId).toBe("page-row");
  expect(thorFocus.getSnapshot().visible).toBe(true);
}

describe("ThorMenuSheetFocus", () => {
  let container: HTMLDivElement | null = null;
  let root: Root | null = null;

  beforeEach(() => {
    thorFocus.reset();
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
    thorFocus.reset();
  });

  it("takes the cursor to the first row when the pad opened the menu", () => {
    const handlers = { first: vi.fn(), second: vi.fn() };
    showPageCursor();
    renderMenu(root!, handlers);

    expect(thorFocus.hasTrap()).toBe(true);
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
  });

  it("takes the cursor on the first press when a touch opened the menu", () => {
    const handlers = { first: vi.fn(), second: vi.fn() };
    renderMenu(root!, handlers);
    expect(thorFocus.hasTrap()).toBe(true);
    // A ring hidden by the touch stays where it was until the pad is used.
    expect(thorFocus.getSnapshot().focusedId).toBeNull();

    act(() => thorFocus.move("down"));

    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
  });

  it("moves between rows and steps over a disabled one", () => {
    const handlers = { first: vi.fn(), second: vi.fn() };
    renderMenu(root!, handlers);
    // jsdom has no layout; give the rows the geometry a sheet would have measured.
    act(() => {
      thorFocus.setRect("row-1", { x: 0, y: 0, width: 300, height: 40 });
      thorFocus.setRect("row-2", { x: 0, y: 40, width: 300, height: 40 });
    });

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row-2");
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row-2");
  });

  it("runs the focused row on A", () => {
    const handlers = { first: vi.fn(), second: vi.fn() };
    renderMenu(root!, handlers);

    act(() => thorFocus.move("down"));
    act(() => thorFocus.activate());

    expect(handlers.first).toHaveBeenCalledTimes(1);
    expect(handlers.second).not.toHaveBeenCalled();
  });

  it("draws the ring inside the sheet, not behind it", () => {
    renderMenu(root!, { first: vi.fn(), second: vi.fn() });

    // The root layer lives under the sheet's own layer; the lower screen's copy would land behind
    // the panel (card R1-02).
    expect(container?.querySelector('[data-testid="thor-focus-ring-layer"]')).not.toBeNull();
  });

  it("keeps no trap while the sheet is closed", () => {
    renderMenu(root!, { first: vi.fn(), second: vi.fn() }, false);

    expect(thorFocus.hasTrap()).toBe(false);
  });

  it("lets go of the cursor when the sheet goes away", () => {
    renderMenu(root!, { first: vi.fn(), second: vi.fn() });
    expect(thorFocus.hasTrap()).toBe(true);

    act(() => {
      root?.unmount();
    });
    root = null;

    expect(thorFocus.hasTrap()).toBe(false);
    expect(thorFocus.getSnapshot().focusedId).toBeNull();
  });

  it("reveals a row through the reveal the sheet's scroll view published", () => {
    const revealed: FocusScrollRow[] = [];
    const reveal = (row: FocusScrollRow) => {
      revealed.push(row);
    };
    /** The sheet's own scroll view, inside the content the rows are drawn in. */
    function Sheet() {
      usePublishFocusScrollRegion({ reveal });
      return null;
    }

    act(() => {
      root?.render(
        <ThorMenuSheetFocus active>
          <Sheet />
          <SlotRow id="row-1" label="Copy path" onActivate={vi.fn()} />
          <SlotRow id="row-2" label="Archive" onActivate={vi.fn()} />
        </ThorMenuSheetFocus>,
      );
    });

    // jsdom has no layout; give the rows the geometry a sheet would have measured, one of them
    // below the sheet's fold.
    act(() => {
      thorFocus.setRect("row-1", { x: 0, y: 40, width: 300, height: 40 });
      thorFocus.setRect("row-2", { x: 0, y: 900, width: 300, height: 40 });
    });
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("row-1");

    act(() => thorFocus.move("down"));

    expect(thorFocus.getSnapshot().focusedId).toBe("row-2");
    expect(revealed.at(-1)).toEqual({ x: 0, y: 900, width: 300, height: 40 });
  });

  // THOR(p2-33b): the sheet is what the right stick moves while it is up, and the page behind it
  // takes the stick back once the sheet closes.
  it("takes the right stick from the page under it, and gives it back", () => {
    vi.useFakeTimers();
    const pageSteps: number[] = [];
    const sheetSteps: number[] = [];
    /** A page row list, attached to the lower screen's stick. */
    function Page() {
      useLowerScrollSink(
        { scrollBy: (deltaDp) => pageSteps.push(deltaDp), canScroll: () => true },
        true,
      );
      return null;
    }
    /** The sheet's own scroll view: the only thing that can move the menu. */
    function Sheet() {
      usePublishFocusScrollRegion({
        reveal: () => {},
        scrollBy: (deltaDp) => sheetSteps.push(deltaDp),
        canScroll: () => true,
        viewport: () => ({ top: 0, height: 400, offset: 0 }),
      });
      return null;
    }
    function screen(menuOpen: boolean) {
      return (
        <FloatingPanelPortalHostNameProvider hostName="thor-bottom" lowerSurface>
          <Page />
          <ThorMenuSheetFocus active={menuOpen}>
            <Sheet />
            <SlotRow id="row-1" label="Copy path" onActivate={vi.fn()} />
          </ThorMenuSheetFocus>
        </FloatingPanelPortalHostNameProvider>
      );
    }
    function scrollOneFrame() {
      act(() => {
        lowerScroll.publish(1);
      });
      act(() => {
        vi.advanceTimersByTime(16);
      });
    }

    act(() => {
      root?.render(screen(true));
    });
    scrollOneFrame();
    expect(sheetSteps).toHaveLength(1);
    expect(pageSteps).toEqual([]);

    act(() => {
      root?.render(screen(false));
    });
    scrollOneFrame();
    expect(pageSteps).toHaveLength(1);

    act(() => {
      lowerScroll.publish(0);
    });
    vi.useRealTimers();
  });
});
