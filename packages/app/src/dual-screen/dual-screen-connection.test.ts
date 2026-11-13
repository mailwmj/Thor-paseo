import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  IDLE_DUAL_STATE,
  ZERO_IME_INSET,
  type BottomImeInset,
  type DualSnapshot,
  type DualState,
} from "./native";

const order: string[] = [];
const handlers: { snapshot?: (snapshot: DualSnapshot) => void } = {};
const initial: { current: DualSnapshot } = {
  current: {
    sequence: 0,
    reason: "init",
    dual: { ...IDLE_DUAL_STATE },
    metrics: null,
    ime: ZERO_IME_INSET,
  },
};

vi.mock("./native", async () => {
  const actual = await vi.importActual<typeof import("./native")>("./native");
  return {
    ...actual,
    subscribeDualSnapshot: (handler: (snapshot: DualSnapshot) => void) => {
      order.push("subscribe");
      handlers.snapshot = handler;
      return () => {};
    },
    getDualSnapshot: () => {
      order.push("snapshot");
      return initial.current;
    },
  };
});

const { connectDualScreenState } = await import("./dual-screen-connection");
const { computeDualActive, useDualScreenStore } = await import("./dual-screen-store");

function dual(overrides: Partial<DualState> = {}): DualState {
  return {
    surfaceMounted: true,
    surfaceVisible: true,
    displayOn: true,
    foreground: true,
    displayId: 4,
    generation: 1,
    reason: "test",
    ...overrides,
  };
}

function imeInset(bottomPx: number): BottomImeInset {
  return { generation: 1, bottomPx, densityDpi: 369 };
}

describe("connectDualScreenState", () => {
  beforeEach(() => {
    order.length = 0;
    handlers.snapshot = undefined;
    initial.current = {
      sequence: 0,
      reason: "init",
      dual: { ...IDLE_DUAL_STATE },
      metrics: null,
      ime: ZERO_IME_INSET,
    };
    useDualScreenStore.getState().reset();
  });

  it("subscribes before it reads the snapshot, so a mount in between is not lost", () => {
    connectDualScreenState();

    expect(order).toEqual(["subscribe", "snapshot"]);
  });

  it("does not let a snapshot published before an event overwrite that event", () => {
    initial.current = {
      sequence: 3,
      reason: "startup",
      dual: dual(),
      metrics: { generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset(0),
    };
    connectDualScreenState();
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);

    // The keyboard opens after the snapshot was taken.
    handlers.snapshot?.({
      sequence: 4,
      reason: "ime",
      dual: dual(),
      metrics: { generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset(603),
    });
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);

    // Replaying the older snapshot (the read that was in flight) must not roll it back.
    useDualScreenStore.getState().applySnapshot(initial.current);
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);
  });

  it("starts from the native facts on a cold start", () => {
    initial.current = {
      sequence: 5,
      reason: "snapshot",
      dual: dual(),
      metrics: { generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset(0),
    };

    connectDualScreenState();

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(true);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
  });

  it("keeps single-screen behaviour after a suspended snapshot", () => {
    connectDualScreenState();

    handlers.snapshot?.({
      sequence: 6,
      reason: "bottom-off",
      dual: dual({ surfaceVisible: false, generation: 2 }),
      metrics: null,
      ime: imeInset(0),
    });

    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);
  });
});
