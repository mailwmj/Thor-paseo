import { describe, expect, it } from "vitest";
import { createNotificationOpenRouter } from "@/notification-open/model";
import type { NotificationOpenSource, NotificationTap } from "@/notification-open/source";
import { thorNotificationDeliveryId } from "./model";
import { withThorNotificationDeliveries } from "./tap-delivery";

class FakeSource implements NotificationOpenSource {
  listeners = new Set<(tap: NotificationTap) => void>();
  acknowledged: string[] = [];
  constructor(readonly launch: NotificationTap | null = null) {}
  subscribe(onTap: (tap: NotificationTap) => void) {
    this.listeners.add(onTap);
    return () => {
      this.listeners.delete(onTap);
    };
  }
  async takeLaunchTap() {
    return this.launch;
  }
  acknowledge(tap: NotificationTap) {
    this.acknowledged.push(tap.id);
  }
  tap(tap: NotificationTap) {
    for (const listener of this.listeners) listener(tap);
  }
}

/** One delivery of the notification this agent already has on screen (P2-18 keeps one per agent). */
function agentTap(delivery: string | undefined): NotificationTap {
  return {
    id: "thor-agent:srv-1:ag-1",
    data: {
      serverId: "srv-1",
      agentId: "ag-1",
      reason: "error",
      ...(delivery === undefined ? {} : { thorDeliveryId: delivery }),
    },
  };
}

function setup(source: NotificationOpenSource) {
  const opened: string[] = [];
  const router = createNotificationOpenRouter({
    source,
    openAgent: (target) => opened.push(target.agentId),
    openTerminal: () => {},
    openRoute: () => {},
    whenReadyToNavigate: () => Promise.resolve(),
  });
  router.start();
  return opened;
}

async function flush() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe("notification tap delivery", () => {
  it("is unique per post, so one agent's next notification is another delivery", () => {
    expect(thorNotificationDeliveryId(1, 0)).toBe("thor-delivery:1:0");
    expect(thorNotificationDeliveryId(2, 0)).not.toBe(thorNotificationDeliveryId(1, 0));
    expect(thorNotificationDeliveryId(1, 1)).not.toBe(thorNotificationDeliveryId(1, 0));
  });

  it("leaves a tap without a delivery id alone", async () => {
    const source = new FakeSource();
    const opened = setup(withThorNotificationDeliveries(source));
    source.tap(agentTap(undefined));
    await flush();
    expect(opened).toEqual(["ag-1"]);
  });

  it("drops a second tap when upstream dedupes by identifier alone", async () => {
    const source = new FakeSource();
    const opened = setup(source);
    const first = agentTap("thor-delivery:1:0");
    source.tap(first);
    await flush();
    source.tap(agentTap("thor-delivery:2:0"));
    await flush();
    // The root cause, recorded: same identifier, so `handledIds` treats delivery 2 as a replay.
    expect(opened).toEqual(["ag-1"]);
  });

  it("dispatches a second tap on the same agent once the delivery id is in the key", async () => {
    const source = new FakeSource();
    const opened = setup(withThorNotificationDeliveries(source));
    source.tap(agentTap("thor-delivery:1:0"));
    await flush();
    source.tap(agentTap("thor-delivery:2:0"));
    await flush();
    expect(opened).toEqual(["ag-1", "ag-1"]);
    expect(source.acknowledged).toHaveLength(2);
  });

  it("still drops a replay of the same delivery", async () => {
    const source = new FakeSource();
    const opened = setup(withThorNotificationDeliveries(source));
    source.tap(agentTap("thor-delivery:3:0"));
    await flush();
    source.tap(agentTap("thor-delivery:3:0"));
    await flush();
    expect(opened).toEqual(["ag-1"]);
  });

  it("keys the launch tap the same way as a listener tap", async () => {
    const source = new FakeSource(agentTap("thor-delivery:4:0"));
    const opened = setup(withThorNotificationDeliveries(source));
    source.tap(agentTap("thor-delivery:4:0"));
    await flush();
    expect(opened).toEqual(["ag-1"]);
  });
});
