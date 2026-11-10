import type { NotificationOpenSource, NotificationTap } from "@/notification-open/source";
import { dualLog } from "../dual-screen-connection";

/**
 * The tap side of P2-18's one-notification-per-agent rule.
 *
 * `@/notification-open` dedupes responses by the notification identifier, which is the right key for
 * a sender that posts a new identifier per notification. Thor coalesces instead: every update of an
 * agent replaces the notification that carries the agent's stable identifier. Once an agent's
 * notification had been tapped, the identifier was already in the router's handled set, so a later
 * tap on that same agent was dropped as a replay — the app came to the foreground and nothing else
 * happened. A per-delivery id in the payload separates the two cases: the next delivery carries a
 * new id, a replayed response carries the id it was posted with.
 *
 * The delivery id also makes the log line below the first place to look on a device: a tap that the
 * app never logs did not reach JS at all, while one that is logged and not followed by
 * `notify open` was stopped by the router.
 */
export function withThorNotificationDeliveries(
  source: NotificationOpenSource,
): NotificationOpenSource {
  return {
    subscribe(onTap) {
      return source.subscribe((tap) => onTap(keyedTap(tap)));
    },
    async takeLaunchTap() {
      const tap = await source.takeLaunchTap();
      return tap ? keyedTap(tap) : null;
    },
    acknowledge(tap) {
      // The native acknowledgement clears the last response; it does not read the id.
      source.acknowledge(tap);
    },
  };
}

function readDeliveryId(tap: NotificationTap): string {
  if (!tap.data) return "";
  const value: unknown = Reflect.get(tap.data, "thorDeliveryId");
  return typeof value === "string" ? value.trim() : "";
}

/** `identifier#delivery`, or the bare identifier for a sender that posts no delivery id. */
function keyedTap(tap: NotificationTap): NotificationTap {
  const delivery = readDeliveryId(tap);
  if (!delivery) return tap;
  dualLog(`notify tap id=${tap.id} delivery=${delivery}`);
  return { id: `${tap.id}#${delivery}`, data: tap.data };
}
