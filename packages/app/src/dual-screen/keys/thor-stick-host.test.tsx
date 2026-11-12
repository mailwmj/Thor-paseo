/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GamepadStickEvent } from "../native-contract";
import type { ThorKeyContext } from "./key-table";

/**
 * The host is a wire: native stick readings in, the driver out. Both ends are mocked or inspected
 * here so the test asserts the wiring, not the panels the stick scrolls.
 */
const mocks = vi.hoisted(() => ({
  stickHandler: null as null | ((event: GamepadStickEvent) => void),
  context: null as unknown,
}));

vi.mock("../native", () => ({
  subscribeGamepadStick: (handler: (event: GamepadStickEvent) => void) => {
    mocks.stickHandler = handler;
    return () => {
      mocks.stickHandler = null;
    };
  },
}));

vi.mock("./press-context", () => ({
  readThorKeyContext: () => mocks.context,
}));

import { upperScroll } from "./upper-scroll";
import { ThorStickHost } from "./thor-stick-host";

const FREE_SCREEN: ThorKeyContext = {
  keyboardVisible: false,
  focusTrapActive: false,
  approvalVisible: false,
  overlayVisible: false,
  conversationOpen: false,
  moreSubpageOpen: false,
  bottomTab: "input",
  terminal: null,
  terminalPassThrough: true,
  focusVisible: false,
  focusOpenOnTop: false,
  browserCanGoBack: false,
};

const steps: number[] = [];
let detachSink: (() => void) | null = null;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

function pushReading(axisY: number) {
  const handler = mocks.stickHandler;
  if (!handler) throw new Error("the host did not subscribe to native stick readings");
  act(() => {
    handler({ axisY });
  });
}

describe("right stick host", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    steps.length = 0;
    mocks.context = FREE_SCREEN;
    detachSink = upperScroll.attach({ scrollBy: (deltaDp: number) => steps.push(deltaDp) });
    container = document.createElement("div");
    root = createRoot(container);
    act(() => {
      root?.render(<ThorStickHost />);
    });
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    container = null;
    // A held stick from a failed test must not keep scrolling into the next one.
    upperScroll.publish(0);
    detachSink?.();
    detachSink = null;
    vi.useRealTimers();
  });

  it("subscribes to native readings and stops when it unmounts", () => {
    expect(mocks.stickHandler).not.toBeNull();
    act(() => {
      root?.unmount();
    });
    root = null;
    expect(mocks.stickHandler).toBeNull();
  });

  it("scrolls the upper screen with the readings native publishes", () => {
    pushReading(1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]).toBeGreaterThan(0);

    // Pushed the other way: the upper screen scrolls back.
    steps.length = 0;
    pushReading(-1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(steps[0]).toBeLessThan(0);
  });

  it("does not scroll the upper screen behind an approval card", () => {
    mocks.context = { ...FREE_SCREEN, approvalVisible: true };
    pushReading(1);
    act(() => {
      vi.advanceTimersByTime(64);
    });
    expect(steps).toEqual([]);
  });

  it("does not scroll the upper screen behind an overlay", () => {
    mocks.context = { ...FREE_SCREEN, overlayVisible: true };
    pushReading(1);
    act(() => {
      vi.advanceTimersByTime(64);
    });
    expect(steps).toEqual([]);
  });

  it("stops a running scroll when the card the stick was ignoring appears", () => {
    pushReading(1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    const beforeCard = steps.length;
    expect(beforeCard).toBeGreaterThan(0);

    mocks.context = { ...FREE_SCREEN, approvalVisible: true };
    act(() => {
      vi.advanceTimersByTime(160);
    });
    expect(steps).toHaveLength(beforeCard);
  });
});
