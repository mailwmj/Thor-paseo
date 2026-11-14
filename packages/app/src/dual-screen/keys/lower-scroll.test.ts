import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * P2-33b: the lower screen's driver is the upper screen's arithmetic with two things of its own —
 * which screen may move, and that it owns a separate list of attachments.
 */
const mocks = vi.hoisted(() => ({ approvalVisible: false }));

vi.mock("./press-context", () => ({
  readThorKeyContext: () => ({
    keyboardVisible: false,
    focusTrapActive: false,
    approvalVisible: mocks.approvalVisible,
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
  }),
}));

import { lowerScroll } from "./lower-scroll";
import { upperScroll } from "./upper-scroll";

describe("lower screen scroll driver", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.approvalVisible = false;
  });

  afterEach(() => {
    lowerScroll.publish(0);
    upperScroll.publish(0);
    vi.useRealTimers();
  });

  it("moves the surface attached to the lower screen, not the upper screen's", () => {
    const lowerSteps: number[] = [];
    const upperSteps: number[] = [];
    const detachLower = lowerScroll.attach({ scrollBy: (deltaDp) => lowerSteps.push(deltaDp) });
    const detachUpper = upperScroll.attach({ scrollBy: (deltaDp) => upperSteps.push(deltaDp) });

    lowerScroll.publish(1);
    vi.advanceTimersByTime(16);

    expect(lowerSteps).toHaveLength(1);
    expect(upperSteps).toEqual([]);

    detachLower();
    detachUpper();
  });

  it("stops the page while an approval card is asking its question", () => {
    const steps: number[] = [];
    const detach = lowerScroll.attach({ scrollBy: (deltaDp) => steps.push(deltaDp) });

    lowerScroll.publish(1);
    vi.advanceTimersByTime(16);
    expect(steps).toHaveLength(1);

    mocks.approvalVisible = true;
    vi.advanceTimersByTime(64);
    expect(steps).toHaveLength(1);

    detach();
  });
});
