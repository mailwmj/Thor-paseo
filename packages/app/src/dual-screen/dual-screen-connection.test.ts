import { beforeEach, describe, expect, it, vi } from "vitest";
import { IDLE_DUAL_STATE, type BottomImeInset, type DualSnapshot, type DualState } from "./native";

const order: string[] = [];
const handlers: {
  dual?: (state: DualState) => void;
  ime?: (inset: BottomImeInset) => void;
} = {};
const snapshot: { current: DualSnapshot } = {
  current: { ...IDLE_DUAL_STATE, sequence: 0 } as never,
};

vi.mock("./native", async () => {
  const actual = await vi.importActual<typeof import("./native")>("./native");
  return {
    ...actual,
    subscribeDualState: (handler: (state: DualState) => void) => {
      order.push("subscribe-dual");
      handlers.dual = handler;
      return () => {};
    },
    subscribeBottomSurfaceMetrics: () => {
      order.push("subscribe-surface");
      return () => {};
    },
    subscribeBottomImeInset: (handler: (inset: BottomImeInset) => void) => {
      order.push("subscribe-ime");
      handlers.ime = handler;
      return () => {};
    },
    getDualSnapshot: () => {
      order.push("snapshot");
      return snapshot.current;
    },
  };
});

const { connectDualScreenState } = await import("./dual-screen-connection");
const { computeDualActive, useDualScreenStore } = await import("./dual-screen-store");

function dual(overrides: Partial<DualState> = {}): DualState {
  return {
    sequence: 1,
    surfaceMounted: true,
    displayOn: true,
    foreground: true,
    displayId: 4,
    generation: 1,
    reason: "test",
    ...overrides,
  };
}

function imeInset(overrides: Partial<BottomImeInset> = {}): BottomImeInset {
  return { sequence: 1, generation: 1, bottomPx: 603, densityDpi: 369, ...overrides };
}

describe("connectDualScreenState", () => {
  beforeEach(() => {
    order.length = 0;
    handlers.dual = undefined;
    handlers.ime = undefined;
    snapshot.current = {
      sequence: 0,
      dual: { ...IDLE_DUAL_STATE },
      metrics: null,
      ime: { sequence: 0, generation: 0, bottomPx: 0, densityDpi: 0 },
    };
    useDualScreenStore.getState().reset();
  });

  it("subscribes before it reads the snapshot, so nothing that happens in between is lost", () => {
    connectDualScreenState();

    expect(order).toEqual(["subscribe-dual", "subscribe-surface", "subscribe-ime", "snapshot"]);
  });

  it("does not let a snapshot published before an event overwrite that event", () => {
    snapshot.current = {
      sequence: 3,
      dual: dual({ sequence: 3 }),
      metrics: null,
      ime: imeInset({ sequence: 3, bottomPx: 0 }),
    };
    connectDualScreenState();
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);

    // The keyboard opened after the snapshot was taken: a late snapshot of the same epoch would
    // reset it to 0 if sequence were ignored.
    handlers.ime?.(imeInset({ sequence: 4, bottomPx: 603 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);

    useDualScreenStore.getState().applySnapshot(snapshot.current);
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);
  });

  it("starts from the native facts on a cold start", () => {
    snapshot.current = {
      sequence: 5,
      dual: dual({ sequence: 5 }),
      metrics: { sequence: 5, generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset({ sequence: 5, bottomPx: 0 }),
    };

    connectDualScreenState();

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(true);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
  });
});
