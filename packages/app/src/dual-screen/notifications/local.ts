import * as Notifications from "expo-notifications";
import { dualLog } from "../dual-screen-connection";
import type { ThorNotificationContent } from "./model";

/**
 * Native delivery for the agent-state notifications (P2-18).
 *
 * `trigger: null` presents immediately. The notification handler upstream installs in
 * `@/notification-open/source.native` decides how it is presented; nothing here overrides it, so
 * these notifications behave like every other one this build receives.
 */

let permission: Promise<boolean> | null = null;

/**
 * The notification permission is asked for on the first notification that needs it, not at
 * startup: a build where the feature never fires should never show the system dialog.
 */
function resolvePermission(): Promise<boolean> {
  permission ??= (async () => {
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    if (!existing.canAskAgain) return false;
    const requested = await Notifications.requestPermissionsAsync();
    dualLog(`notify permission granted=${requested.granted}`);
    return requested.granted;
  })().catch((error: unknown) => {
    dualLog(`notify permission failed ${describeError(error)}`);
    return false;
  });
  return permission;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function postThorNotification(content: ThorNotificationContent): Promise<void> {
  const { agentId, reason } = content.data;
  try {
    if (!(await resolvePermission())) {
      dualLog(`notify skip reason=${reason} agent=${agentId} permission=denied`);
      return;
    }
    await Notifications.scheduleNotificationAsync({
      identifier: content.identifier,
      content: { title: content.title, body: content.body, data: content.data },
      trigger: null,
    });
    dualLog(`notify posted reason=${reason} agent=${agentId}`);
  } catch (error) {
    dualLog(`notify failed reason=${reason} agent=${agentId} ${describeError(error)}`);
  }
}
