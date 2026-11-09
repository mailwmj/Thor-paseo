import { AppState, type AppStateStatus } from "react-native";
import { THOR_DUAL_ENABLED } from "@/dual-build-flag";
import { getHostRuntimeStore } from "@/runtime/host-runtime";
import { dualLog } from "./dual-screen-connection";
import { startKeepAlive, subscribeKeepAliveTick } from "./native";

/**
 * Whether the keep-alive foreground service should be started at this moment.
 *
 * Three facts and no timer: the build switch decides whether the feature exists at all, the app
 * state decides the moment, and `running` keeps the call idempotent inside a pause/resume cycle.
 * Starting it in the foreground instead would put a notification on screen for the whole session,
 * which is what starting on the way out avoids.
 */
export function shouldStartKeepAlive(input: {
  dualEnabled: boolean;
  appState: AppStateStatus;
  running: boolean;
}): boolean {
  if (!input.dualEnabled || input.running) return false;
  return input.appState !== "active";
}

interface KeepAliveRuntime {
  dualEnabled: boolean;
  start: () => boolean;
  /** One round of "make sure the daemon connection is alive" work. */
  maintain: () => void;
}

const defaultRuntime: KeepAliveRuntime = {
  dualEnabled: THOR_DUAL_ENABLED,
  start: startKeepAlive,
  // The same call the app makes when it returns to the foreground: on a healthy socket it sends a
  // liveness heartbeat, and on a dropped one it reconnects without waiting out the backoff.
  maintain: () => getHostRuntimeStore().ensureConnectedAll({ verify: true }),
};

/**
 * Starts the keep-alive service the first time the app leaves the foreground, and never stops it
 * while the process lives.
 *
 * Keeping it is the simpler and more reliable half of the choice the card allowed: a service that
 * is already running makes the next departure a no-op, while stopping it would leave the following
 * start to happen from the background, which Android 12+ refuses from an app without a started
 * activity (P2-17). The cost is the standing notification, which the design already accepts.
 *
 * The service alone does not keep the connection: React Native removes the JS timer frame callback
 * when the host pauses, so the client's liveness heartbeat and its reconnect backoff both stop. The
 * native side therefore sends a tick while the app is backgrounded, and each tick runs `maintain`.
 *
 * Returns the unsubscribe function. It only drops the listeners: the service is the native module's
 * to stop when the module is destroyed.
 */
export function connectKeepAlive(
  appState: Pick<typeof AppState, "currentState" | "addEventListener"> = AppState,
  runtime: KeepAliveRuntime = defaultRuntime,
): () => void {
  let running = false;
  const sync = (state: AppStateStatus) => {
    if (!shouldStartKeepAlive({ dualEnabled: runtime.dualEnabled, appState: state, running }))
      return;
    running = runtime.start();
    dualLog(`keep alive start running=${running}`);
  };
  const subscription = appState.addEventListener("change", sync);
  const unsubscribeTick = subscribeKeepAliveTick(() => runtime.maintain());
  // A cold start that somehow reports background before any change event still has to start it.
  sync(appState.currentState);
  return () => {
    subscription.remove();
    unsubscribeTick();
  };
}
