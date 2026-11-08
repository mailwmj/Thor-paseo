import { beforeEach, describe, expect, it } from "vitest";
import { IDLE_DUAL_STATE, type BottomImeInset, type DualState } from "./native";
import { computeDualActive, toDp, useDualScreenStore } from "./dual-screen-store";

function dualState(overrides: Partial<DualState> = {}): DualState {
  return {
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
  return { generation: 1, bottomPx: 603, densityDpi: 369, ...overrides };
}

describe("computeDualActive", () => {
  it("is on only when the surface is mounted, the display is on and the app is in front", () => {
    expect(computeDualActive(dualState())).toBe(true);
    expect(computeDualActive(dualState({ surfaceMounted: false }))).toBe(false);
    expect(computeDualActive(dualState({ displayOn: false }))).toBe(false);
    expect(computeDualActive(dualState({ foreground: false }))).toBe(false);
    expect(computeDualActive(IDLE_DUAL_STATE)).toBe(false);
  });
});

describe("toDp", () => {
  it("keeps the fraction instead of rounding the bottom screen's density", () => {
    // 1240px at 369dpi is 537.7dp, not 538.
    expect(toDp(1240, 369)).toBeCloseTo(537.67, 2);
    expect(toDp(603, 369)).toBeCloseTo(261.46, 2);
    expect(toDp(100, 0)).toBe(0);
  });
});

describe("dual-screen store", () => {
  beforeEach(() => {
    useDualScreenStore.getState().reset();
  });

  it("follows every native transition that leaves dual-screen mode", () => {
    const store = useDualScreenStore.getState();

    store.applyDualState(dualState());
    expect(useDualScreenStore.getState().dual.surfaceMounted).toBe(true);

    // Bottom display switched off.
    store.applyDualState(dualState({ displayOn: false, generation: 2 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applyDualState(dualState({ generation: 3 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);

    // Surface unmounted.
    store.applyDualState(dualState({ surfaceMounted: false, generation: 4 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    // Activity in the background: the surface is still mounted, but it is not visible.
    store.applyDualState(dualState({ foreground: false, generation: 5 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(false);

    store.applyDualState(dualState({ generation: 6 }));
    expect(computeDualActive(useDualScreenStore.getState().dual)).toBe(true);
  });

  it("starts from the native snapshot so a cold start does not report the initial idle state", () => {
    useDualScreenStore.getState().applySnapshot({
      dual: dualState({ generation: 7 }),
      metrics: { generation: 7, widthPx: 1240, heightPx: 1080, densityDpi: 369 },
      ime: imeInset({ generation: 7, bottomPx: 0 }),
    });

    const state = useDualScreenStore.getState();
    expect(computeDualActive(state.dual)).toBe(true);
    expect(state.surface?.widthDp).toBeCloseTo(537.67, 2);
    expect(state.surface?.heightDp).toBeCloseTo(468.29, 2);
    expect(state.ime.bottomDp).toBe(0);
  });

  it("drops IME values produced by a window that no longer exists", () => {
    const store = useDualScreenStore.getState();

    store.applyImeInset(imeInset());
    expect(useDualScreenStore.getState().ime.bottomDp).toBeCloseTo(261.46, 2);

    // The window was unmounted and the surface remounted: epoch 2 publishes the reset.
    store.applyDualState(dualState({ surfaceMounted: false, generation: 2 }));
    store.applyImeInset(imeInset({ generation: 2, bottomPx: 0 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);

    // A late event from the dead window must not bring the value back.
    store.applyImeInset(imeInset({ generation: 1 }));
    expect(useDualScreenStore.getState().ime.bottomDp).toBe(0);
  });

  it("keeps the surface size of the current window and drops an older window's", () => {
    const store = useDualScreenStore.getState();

    store.applySurfaceMetrics({ generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 });
    expect(useDualScreenStore.getState().surface?.widthDp).toBeCloseTo(537.67, 2);

    store.applySurfaceMetrics({ generation: 2, widthPx: 1000, heightPx: 800, densityDpi: 320 });
    expect(useDualScreenStore.getState().surface?.widthDp).toBe(500);

    store.applySurfaceMetrics({ generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 });
    expect(useDualScreenStore.getState().surface?.widthDp).toBe(500);
  });

  it("publishes nothing of the old window when the surface unmounts", () => {
    const store = useDualScreenStore.getState();
    store.applySurfaceMetrics({ generation: 1, widthPx: 1240, heightPx: 1080, densityDpi: 369 });
    store.applyImeInset(imeInset());

    store.applyDualState(dualState({ surfaceMounted: false, generation: 2 }));

    const state = useDualScreenStore.getState();
    expect(state.surface).toBeNull();
    expect(state.ime.bottomDp).toBe(0);
  });
});
