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
  dispatch: vi.fn(),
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

vi.mock("../shared/instances", () => ({
  sharedRootInstances: { dispatcher: { dispatch: (action: unknown) => mocks.dispatch(action) } },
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
  reminderCount: 0,
};

const steps: number[] = [];
let detachSink: (() => void) | null = null;
let container: HTMLDivElement | null = null;
let root: Root | null = null;

function pushReading(axisY: number, rest: Partial<GamepadStickEvent> = {}) {
  const handler = mocks.stickHandler;
  if (!handler) throw new Error("the host did not subscribe to native stick readings");
  act(() => {
    handler({ axisY, ...rest });
  });
}

/** One reading of the left stick, which is the one the upper screen's tabs belong to. */
function pushLeftStick(x: number, y: number) {
  pushReading(y, { stick: "left", axisX: x });
}

/** The upper-tab steps the host asked for, in order: +1 is the next tab, -1 the previous one. */
function topTabSteps(): number[] {
  return mocks.dispatch.mock.calls.map(([action]) => (action as { delta: number }).delta);
}

describe("gamepad stick host", () => {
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
    mocks.dispatch.mockClear();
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
  // P2-33: the left stick scrolls the upper screen, and one ←→ flick steps one tab.
  it("steps one upper tab per flick, the way R1 does", () => {
    pushLeftStick(0.9, 0);
    expect(topTabSteps()).toEqual([1]);
    pushLeftStick(0, 0);
    pushLeftStick(-0.9, 0);
    expect(topTabSteps()).toEqual([1, -1]);
  });

  it("fires once for a push that stays out there", () => {
    pushLeftStick(0.9, 0);
    pushLeftStick(0.95, 0);
    pushLeftStick(1, 0);
    expect(topTabSteps()).toEqual([1]);
  });

  it("waits for the stick to come back before it flicks again", () => {
    pushLeftStick(0.9, 0);
    // Back inside the deadzone, so the next push is a new flick — while still inside it, it is not.
    pushLeftStick(0.2, 0.1);
    expect(topTabSteps()).toEqual([1]);
    pushLeftStick(0.9, 0);
    expect(topTabSteps()).toEqual([1, 1]);
  });

  it("does not flick at rest, below the threshold, or on a diagonal", () => {
    pushLeftStick(0.3, 0);
    pushLeftStick(0.69, 0);
    pushLeftStick(0.8, 0.4);
    // A push the scroll is using is not a flick either.
    pushLeftStick(0.85, 0.4);
    pushLeftStick(0, 0.9);
    expect(topTabSteps()).toEqual([]);
  });

  it("does not flick the upper tabs behind a card or an overlay", () => {
    mocks.context = { ...FREE_SCREEN, approvalVisible: true };
    pushLeftStick(0.9, 0);
    mocks.context = { ...FREE_SCREEN, overlayVisible: true };
    pushLeftStick(0, 0);
    pushLeftStick(0.9, 0);
    expect(topTabSteps()).toEqual([]);
  });

  it("still scrolls the upper screen with the left stick's vertical reading", () => {
    pushLeftStick(0, 1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]).toBeGreaterThan(0);
    expect(topTabSteps()).toEqual([]);
  });

  it("leaves the right stick to scrolling: P2-33b gives it the lower screen", () => {
    pushReading(1, { stick: "right", axisX: 0.9 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(topTabSteps()).toEqual([]);
    expect(steps.length).toBeGreaterThan(0);
  });
});
