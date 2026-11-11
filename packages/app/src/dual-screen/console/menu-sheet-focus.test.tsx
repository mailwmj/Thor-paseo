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
import {
  FocusScrollRegionProvider,
  usePublishFocusScrollRegion,
} from "@/components/ui/focus-scroll-region";
import type { FocusScrollRow } from "@/components/ui/focus-scroll";
import { thorFocus } from "../focus/focus-store";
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

  it("reveals a row through the scroll region the sheet published", () => {
    const revealed: FocusScrollRow[] = [];
    const reveal = (row: FocusScrollRow) => {
      revealed.push(row);
    };
    // The sheet's own scroll view publishes the reveal; everything here sits on the far side of the
    // same portal, so the provider is what carries it to the rows.
    function Sheet() {
      usePublishFocusScrollRegion(reveal);
      return null;
    }

    act(() => {
      root?.render(
        <FocusScrollRegionProvider>
          <Sheet />
          <ThorMenuSheetFocus active>
            <SlotRow id="row-1" label="Copy path" onActivate={vi.fn()} />
            <SlotRow id="row-2" label="Archive" onActivate={vi.fn()} />
          </ThorMenuSheetFocus>
        </FocusScrollRegionProvider>,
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
});
