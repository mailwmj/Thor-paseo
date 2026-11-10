/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

import { FocusSlotProvider, type FocusSlot, type FocusSlotSpec } from "@/components/ui/focus-slot";
import { MenuRoot } from "./menu-root";
import { MenuItem } from "./menu-item";

/** A row that only has to be pressable, for suites that never activate it. */
const NOOP = () => {};

/**
 * THOR(ux-11): the menu engine's rows are what the lower screen's cursor steps through, and they
 * learn that from the surface's slot rather than from a prop on every page.
 */
describe("MenuItem through a focus slot", () => {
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

  function slotSpy(): { slot: FocusSlot; specs: FocusSlotSpec[] } {
    const specs: FocusSlotSpec[] = [];
    const slot = vi.fn<FocusSlot>((spec, node) => {
      specs.push(spec);
      return node;
    }) as unknown as FocusSlot;
    return { slot, specs };
  }

  it("hands the row to the slot with the id the cursor remembers", () => {
    const { slot, specs } = slotSpy();
    act(() => {
      root?.render(
        <MenuRoot>
          <FocusSlotProvider slot={slot}>
            <MenuItem testID="row-copy-path" onSelect={NOOP}>
              Copy path
            </MenuItem>
          </FocusSlotProvider>
        </MenuRoot>,
      );
    });

    expect(specs).toHaveLength(1);
    expect(specs[0].id).toBe("row-copy-path");
    expect(specs[0].disabled).toBe(false);
    expect(container?.querySelector('[data-testid="row-copy-path"]')).not.toBeNull();
  });

  it("still names a row that has no test id of its own", () => {
    const { slot, specs } = slotSpy();
    act(() => {
      root?.render(
        <MenuRoot>
          <FocusSlotProvider slot={slot}>
            <MenuItem onSelect={NOOP}>Archive</MenuItem>
          </FocusSlotProvider>
        </MenuRoot>,
      );
    });

    expect(specs[0].id).toMatch(/^menu-row-/);
  });

  it("runs the row's own action, closing the menu as a press would", () => {
    const { slot, specs } = slotSpy();
    const onSelect = vi.fn();
    act(() => {
      root?.render(
        <MenuRoot defaultOpen>
          <FocusSlotProvider slot={slot}>
            <MenuItem testID="row-archive" onSelect={onSelect}>
              Archive
            </MenuItem>
          </FocusSlotProvider>
        </MenuRoot>,
      );
    });

    act(() => specs[0].onActivate());

    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("marks a disabled row, whose action the slot never runs", () => {
    const { slot, specs } = slotSpy();
    const onSelect = vi.fn();
    act(() => {
      root?.render(
        <MenuRoot defaultOpen>
          <FocusSlotProvider slot={slot}>
            <MenuItem testID="row-labels" disabled onSelect={onSelect}>
              Labels
            </MenuItem>
          </FocusSlotProvider>
        </MenuRoot>,
      );
    });

    expect(specs[0].disabled).toBe(true);
    act(() => specs[0].onActivate());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("draws exactly the row it drew before when no surface provided a slot", () => {
    const { slot, specs } = slotSpy();
    act(() => {
      root?.render(
        <MenuRoot>
          <MenuItem testID="row-plain" onSelect={NOOP}>
            Copy path
          </MenuItem>
        </MenuRoot>,
      );
    });

    expect(slot).not.toHaveBeenCalled();
    expect(specs).toHaveLength(0);
    expect(container?.querySelector('[data-testid="row-plain"]')).not.toBeNull();
  });
});
