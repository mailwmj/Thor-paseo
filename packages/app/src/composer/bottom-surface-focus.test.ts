import { describe, expect, it, vi } from "vitest";
import { createBottomSurfaceFocus } from "./bottom-surface-focus";

/**
 * THOR(smallfix-1): the registry is what X, A and the editor's retry all reach, so the two facts it
 * carries — "focus it" and "is it focused" — have to belong to the same registration.
 */
describe("createBottomSurfaceFocus", () => {
  it("answers whether the registered editor holds focus", () => {
    const registry = createBottomSurfaceFocus();
    let focused = false;
    registry.register(
      () => {},
      () => focused,
    );

    expect(registry.holdsFocus()).toBe(false);
    focused = true;
    expect(registry.holdsFocus()).toBe(true);
  });

  it("says nothing is focused when nothing is registered", () => {
    const registry = createBottomSurfaceFocus();

    expect(registry.focus()).toBe(false);
    expect(registry.holdsFocus()).toBe(false);
  });

  it("replaces the earlier entry, focus answer included", () => {
    const registry = createBottomSurfaceFocus();
    const first = vi.fn();
    const second = vi.fn();
    registry.register(first, () => true);

    registry.register(second, () => false);
    registry.focus();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    expect(registry.holdsFocus()).toBe(false);
  });

  it("keeps the live entry when a replaced owner unmounts", () => {
    const registry = createBottomSurfaceFocus();
    const live = vi.fn();
    const unmountFirst = registry.register(
      () => {},
      () => true,
    );
    registry.register(live, () => true);

    unmountFirst();

    expect(registry.focus()).toBe(true);
    expect(live).toHaveBeenCalledTimes(1);
    expect(registry.holdsFocus()).toBe(true);
  });
});
