import type { AppStateStatus } from "react-native";
import { describe, expect, it, vi } from "vitest";

// The connection module pulls the native module in; the keep-alive logic itself only needs the log.
vi.mock("./dual-screen-connection", () => ({ dualLog: () => {} }));

// Captured so a test can drive the native tick the way the service does on the device.
const ticks = vi.hoisted(() => ({ handler: null as null | (() => void) }));
vi.mock("./native", () => ({
  startKeepAlive: () => false,
  subscribeKeepAliveTick: (handler: () => void) => {
    ticks.handler = handler;
    return () => {
      ticks.handler = null;
    };
  },
}));

const { connectKeepAlive, shouldStartKeepAlive } = await import("./keep-alive");

type Listener = (state: AppStateStatus) => void;

function fakeAppState(initial: AppStateStatus) {
  const listeners = new Set<Listener>();
  return {
    currentState: initial,
    addEventListener: (_event: "change", listener: Listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    },
    emit: (state: AppStateStatus) => {
      for (const listener of listeners) listener(state);
    },
    listenerCount: () => listeners.size,
  };
}

describe("shouldStartKeepAlive", () => {
  it("starts on the way out of the foreground", () => {
    expect(
      shouldStartKeepAlive({ dualEnabled: true, appState: "background", running: false }),
    ).toBe(true);
  });

  it("never starts while the app is active", () => {
    expect(shouldStartKeepAlive({ dualEnabled: true, appState: "active", running: false })).toBe(
      false,
    );
  });

  it("never starts when the build switch is off", () => {
    // The switch is the whole feature: an ordinary build must behave like upstream, with no service
    // and no notification.
    expect(
      shouldStartKeepAlive({ dualEnabled: false, appState: "background", running: false }),
    ).toBe(false);
  });

  it("does not ask twice once the service is running", () => {
    expect(shouldStartKeepAlive({ dualEnabled: true, appState: "background", running: true })).toBe(
      false,
    );
  });
});

describe("connectKeepAlive", () => {
  it("starts once, on the first departure from the foreground", () => {
    const appState = fakeAppState("active");
    const start = vi.fn(() => true);
    connectKeepAlive(appState, { dualEnabled: true, start, maintain: () => {} });

    expect(start).not.toHaveBeenCalled();
    appState.emit("background");
    expect(start).toHaveBeenCalledTimes(1);
    appState.emit("active");
    appState.emit("background");
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("retries on the next departure when native refused the start", () => {
    const appState = fakeAppState("active");
    const start = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    connectKeepAlive(appState, { dualEnabled: true, start, maintain: () => {} });

    appState.emit("background");
    appState.emit("active");
    appState.emit("background");
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("starts nothing when the build switch is off", () => {
    const appState = fakeAppState("active");
    const start = vi.fn(() => true);
    connectKeepAlive(appState, { dualEnabled: false, start, maintain: () => {} });

    appState.emit("background");
    expect(start).not.toHaveBeenCalled();
  });

  it("keeps the connection alive on every native tick", () => {
    // JS timers stop when the host is paused, so the backgrounded app's periodic work arrives as an
    // event instead; without this the relay closes the socket about a minute after HOME.
    const appState = fakeAppState("active");
    const maintain = vi.fn();
    connectKeepAlive(appState, { dualEnabled: true, start: () => true, maintain });

    expect(maintain).not.toHaveBeenCalled();
    ticks.handler?.();
    expect(maintain).toHaveBeenCalledTimes(1);
  });

  it("drops the native tick subscription when the caller unmounts", () => {
    const disconnect = connectKeepAlive(fakeAppState("active"), {
      dualEnabled: true,
      start: () => true,
      maintain: () => {},
    });
    expect(ticks.handler).not.toBeNull();
    disconnect();
    expect(ticks.handler).toBeNull();
  });

  it("stops listening when the caller unmounts", () => {
    const appState = fakeAppState("active");
    const start = vi.fn(() => true);
    const disconnect = connectKeepAlive(appState, { dualEnabled: true, start, maintain: () => {} });

    expect(appState.listenerCount()).toBe(1);
    disconnect();
    expect(appState.listenerCount()).toBe(0);
    appState.emit("background");
    expect(start).not.toHaveBeenCalled();
  });
});
