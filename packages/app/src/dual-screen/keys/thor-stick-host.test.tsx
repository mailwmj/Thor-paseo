/**
 * @vitest-environment jsdom
 */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GamepadStickEvent } from "../native-contract";
import type { ThorKeyHandlers } from "./apply-intent";
import type { ThorKeyContext, ThorKeyIntent } from "./key-table";

/**
 * The host is a wire: native stick readings in, the driver out. Both ends are mocked or inspected
 * here so the test asserts the wiring, not the panels the stick scrolls.
 */
const mocks = vi.hoisted(() => ({
  stickHandler: null as null | ((event: GamepadStickEvent) => void),
  context: null as unknown,
  dispatch: vi.fn(),
}));

/** THOR(p2-33b review): every intent a flick hands to the dispatcher, in order. */
const intents = vi.hoisted(() => [] as ThorKeyIntent[]);

vi.mock("./apply-intent", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./apply-intent")>();
  return {
    ...actual,
    applyThorKeyIntent: (intent: ThorKeyIntent, handlers: ThorKeyHandlers) => {
      intents.push(intent);
      actual.applyThorKeyIntent(intent, handlers);
    },
  };
});

// The host now reaches the whole key-table handler set, so the rest of the native surface stays as
// the no-op module tests already load; only the readings are captured here.
vi.mock("../native", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../native")>()),
  subscribeGamepadStick: (handler: (event: GamepadStickEvent) => void) => {
    mocks.stickHandler = handler;
    return () => {
      mocks.stickHandler = null;
    };
  },
}));

vi.mock("./press-context", async () => {
  // The tab the flick steps from is the store's, exactly as `readThorKeyContext` reads it; the rest
  // of what the lower screen shows is what a test sets.
  const { useConsoleTabStore } = await import("../console/console-tab-store");
  return {
    readThorKeyContext: () => ({
      ...(mocks.context as ThorKeyContext),
      bottomTab: useConsoleTabStore.getState().activeTab,
    }),
  };
});

vi.mock("../shared/instances", () => ({
  sharedRootInstances: { dispatcher: { dispatch: (action: unknown) => mocks.dispatch(action) } },
}));

import { upperScroll } from "./upper-scroll";
import { lowerScroll } from "./lower-scroll";
import { useConsoleTabStore } from "../console/console-tab-store";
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
  readReminderCount: () => 0,
};

const steps: number[] = [];
/** THOR(p2-33b): the lower screen's steps — the right stick's, never the left one's. */
const lowerSteps: number[] = [];
let detachSink: (() => void) | null = null;
let detachLowerSink: (() => void) | null = null;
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

/** One reading of the right stick, which is the one the lower screen belongs to (P2-33b). */
function pushRightStick(x: number, y: number) {
  pushReading(y, { stick: "right", axisX: x });
}

/** The lower tab the flick asked for, in tab bar order. */
function lowerTab(): string {
  return useConsoleTabStore.getState().activeTab;
}

function scrollOneFrame() {
  act(() => {
    vi.advanceTimersByTime(16);
  });
}

/** The upper-tab steps the host asked for, in order: +1 is the next tab, -1 the previous one. */
function topTabSteps(): number[] {
  return mocks.dispatch.mock.calls.map(([action]) => (action as { delta: number }).delta);
}

describe("gamepad stick host", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    steps.length = 0;
    lowerSteps.length = 0;
    intents.length = 0;
    mocks.context = FREE_SCREEN;
    useConsoleTabStore.getState().reset();
    detachSink = upperScroll.attach({ scrollBy: (deltaDp: number) => steps.push(deltaDp) });
    detachLowerSink = lowerScroll.attach({
      scrollBy: (deltaDp: number) => lowerSteps.push(deltaDp),
    });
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
    lowerScroll.publish(0);
    mocks.dispatch.mockClear();
    detachSink?.();
    detachSink = null;
    detachLowerSink?.();
    detachLowerSink = null;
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

  it("scrolls the upper screen with the left stick's readings", () => {
    pushLeftStick(0, 1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(steps.length).toBeGreaterThan(0);
    expect(steps[0]).toBeGreaterThan(0);

    // Pushed the other way: the upper screen scrolls back.
    steps.length = 0;
    pushLeftStick(0, -1);
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(steps[0]).toBeLessThan(0);
  });

  it("does not scroll the upper screen behind an approval card", () => {
    mocks.context = { ...FREE_SCREEN, approvalVisible: true };
    pushLeftStick(0, 1);
    act(() => {
      vi.advanceTimersByTime(64);
    });
    expect(steps).toEqual([]);
  });

  it("does not scroll the upper screen behind an overlay", () => {
    mocks.context = { ...FREE_SCREEN, overlayVisible: true };
    pushLeftStick(0, 1);
    act(() => {
      vi.advanceTimersByTime(64);
    });
    expect(steps).toEqual([]);
  });

  it("stops a running scroll when the card the stick was ignoring appears", () => {
    pushLeftStick(0, 1);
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

  it("leaves the right stick to the lower screen, not the upper one", () => {
    pushRightStick(0, 1);
    scrollOneFrame();

    expect(lowerSteps.length).toBeGreaterThan(0);
    expect(lowerSteps[0]).toBeGreaterThan(0);
    // P2-33b: the upper screen belongs to the left stick alone.
    expect(steps).toEqual([]);
    expect(topTabSteps()).toEqual([]);
  });

  // P2-33b: the right stick's ←→ flick steps the lower tab bar, wrapping at both ends.
  it("steps one lower tab per flick, wrapping at both ends", () => {
    pushRightStick(0.9, 0);
    expect(lowerTab()).toBe("projects");
    pushRightStick(0, 0);
    pushRightStick(0.9, 0);
    pushRightStick(0, 0);
    pushRightStick(0.9, 0);
    pushRightStick(0, 0);
    pushRightStick(0.9, 0);
    pushRightStick(0, 0);
    pushRightStick(0.9, 0);
    // Past the right end: back to the input page.
    expect(lowerTab()).toBe("input");

    pushRightStick(0, 0);
    pushRightStick(-0.9, 0);
    expect(lowerTab()).toBe("more");
  });

  it("fires once for a right-stick push that stays out there", () => {
    pushRightStick(0.9, 0);
    pushRightStick(0.95, 0);
    pushRightStick(1, 0);
    expect(lowerTab()).toBe("projects");
  });

  it("does not flick the lower tabs at rest, below the threshold, or on a diagonal", () => {
    pushRightStick(0.3, 0);
    pushRightStick(0.69, 0);
    pushRightStick(0.8, 0.4);
    pushRightStick(0.85, 0.4);
    pushRightStick(0, 0.9);
    expect(lowerTab()).toBe("input");
  });

  it("leaves the lower tabs alone from a conversation page, a card, a sheet or an approval", () => {
    const blocked: Partial<ThorKeyContext>[] = [
      { conversationOpen: true },
      { focusTrapActive: true },
      { overlayVisible: true },
      { approvalVisible: true },
    ];
    for (const page of blocked) {
      mocks.context = { ...FREE_SCREEN, ...page };
      pushRightStick(0, 0);
      pushRightStick(0.9, 0);
      expect(lowerTab()).toBe("input");
    }
  });

  // Native publishes both readings for one motion event, left first and then right, so the right
  // stick's centred reading arrives while the left one is held. It must stop the lower screen's
  // scroll only — the driver that owns it — or the left stick could never scroll anything.
  it("does not let one stick's reading stop the other stick's scroll", () => {
    pushLeftStick(0, 1);
    pushRightStick(0, 0);
    scrollOneFrame();
    expect(steps).toHaveLength(1);
    expect(lowerSteps).toEqual([]);

    // The other way round: the left stick is back at rest while the right one scrolls the lower
    // screen, and the lower screen keeps moving.
    steps.length = 0;
    pushRightStick(0, 1);
    pushLeftStick(0, 0);
    scrollOneFrame();
    expect(lowerSteps).toHaveLength(1);
    expect(steps).toEqual([]);
  });

  // THOR(p2-33b review): a flick names the key table's intent and the dispatcher runs it, exactly as
  // a press does — the whole intent, not one field read out of an intent built beside it.
  it("names the upper screen's tab step as the key table's intent", () => {
    pushLeftStick(0.9, 0);

    expect(intents.at(-1)).toEqual({ kind: "top-tab", delta: 1 });
  });

  it("names the lower tab bar's next tab as the key table's intent", () => {
    pushRightStick(0.9, 0);

    expect(intents.at(-1)).toEqual({ kind: "bottom-tab", tab: "projects" });
  });

  it("keeps the two sticks' flicks apart", () => {
    // One push of each: the left one disarms only the left stick, and the right one only itself.
    pushLeftStick(0.9, 0);
    pushRightStick(0.9, 0);
    expect(topTabSteps()).toEqual([1]);
    expect(lowerTab()).toBe("projects");
  });
});
