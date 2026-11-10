/** @vitest-environment jsdom */
/**
 * UX-11 §A-3: "应用打开一会儿就进入系统的屏幕保护". While the lower screen is up the upper screen has
 * to stay awake, and the lock has to be released the moment the app leaves the foreground or the
 * lower screen closes, or the system's own timeout can never do its job again.
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  activate: vi.fn(async () => {}),
  deactivate: vi.fn(async () => {}),
}));

vi.mock("expo-keep-awake", () => ({
  activateKeepAwakeAsync: native.activate,
  deactivateKeepAwake: native.deactivate,
}));
vi.mock("../dual-screen-connection", () => ({ dualLog: () => {} }));

const { THOR_SCREEN_AWAKE_TAG, useScreenAwake } = await import("./screen-awake");

function Harness({ active }: { active: boolean }) {
  useScreenAwake(active);
  return null;
}

beforeEach(() => {
  native.activate.mockClear();
  native.deactivate.mockClear();
});

afterEach(cleanup);

describe("useScreenAwake", () => {
  it("takes the lock while dual-screen mode is on", () => {
    render(<Harness active />);
    expect(native.activate).toHaveBeenCalledWith(THOR_SCREEN_AWAKE_TAG);
    expect(native.deactivate).not.toHaveBeenCalled();
  });

  it("takes no lock with dual-screen mode off", () => {
    render(<Harness active={false} />);
    expect(native.activate).not.toHaveBeenCalled();
  });

  it("releases the lock when the app leaves the foreground or the lower screen closes", () => {
    const view = render(<Harness active />);
    view.rerender(<Harness active={false} />);
    expect(native.deactivate).toHaveBeenCalledWith(THOR_SCREEN_AWAKE_TAG);
  });

  it("releases the lock on unmount", () => {
    const view = render(<Harness active />);
    view.unmount();
    expect(native.deactivate).toHaveBeenCalledWith(THOR_SCREEN_AWAKE_TAG);
  });
});
