import { afterEach, describe, expect, it } from "vitest";
import {
  confirmBottomDialog,
  getBottomConfirmSnapshot,
  resetBottomConfirmDialogs,
  settleBottomConfirm,
} from "./bottom-confirm-dialog";

const INPUT = {
  title: "Archive subagent?",
  message: "Remove this subagent from the track.",
  confirmLabel: "Archive",
  cancelLabel: "Cancel",
  destructive: true,
};

afterEach(() => {
  resetBottomConfirmDialogs();
});

describe("confirmBottomDialog", () => {
  it("settles true when the user confirms", async () => {
    const result = confirmBottomDialog(INPUT);
    const active = getBottomConfirmSnapshot().active;
    expect(active).not.toBeNull();

    settleBottomConfirm(active!.id, true);

    await expect(result).resolves.toBe(true);
    expect(getBottomConfirmSnapshot().active).toBeNull();
  });

  it("settles false when the user cancels or dismisses", async () => {
    const result = confirmBottomDialog(INPUT);
    settleBottomConfirm(getBottomConfirmSnapshot().active!.id, false);
    await expect(result).resolves.toBe(false);
  });

  it("settles once when the same request is closed twice", async () => {
    const first = confirmBottomDialog(INPUT);
    const second = confirmBottomDialog(INPUT);
    const [firstRequest, secondRequest] = [
      getBottomConfirmSnapshot().active!,
      getBottomConfirmSnapshot().queued[0]!,
    ];

    settleBottomConfirm(firstRequest.id, true);
    // A dismissal arriving after the first close (backdrop plus Back, say) must not settle the
    // next request or the finished one again.
    settleBottomConfirm(firstRequest.id, false);

    await expect(first).resolves.toBe(true);
    expect(getBottomConfirmSnapshot().active?.id).toBe(secondRequest.id);
    settleBottomConfirm(secondRequest.id, false);
    await expect(second).resolves.toBe(false);
  });

  it("queues concurrent requests and shows them one at a time", async () => {
    const first = confirmBottomDialog(INPUT);
    const second = confirmBottomDialog({ ...INPUT, title: "Detach subagent?" });

    const initial = getBottomConfirmSnapshot();
    expect(initial.active?.input.title).toBe(INPUT.title);
    expect(initial.queued.map((request) => request.input.title)).toEqual(["Detach subagent?"]);

    settleBottomConfirm(initial.active!.id, true);
    const afterFirst = getBottomConfirmSnapshot();
    expect(afterFirst.active?.input.title).toBe("Detach subagent?");
    expect(afterFirst.queued).toHaveLength(0);

    settleBottomConfirm(afterFirst.active!.id, false);
    await expect(first).resolves.toBe(true);
    await expect(second).resolves.toBe(false);
  });

  it("settles every open request false when the bottom screen unmounts", async () => {
    const first = confirmBottomDialog(INPUT);
    const second = confirmBottomDialog(INPUT);

    resetBottomConfirmDialogs();

    await expect(first).resolves.toBe(false);
    await expect(second).resolves.toBe(false);
    expect(getBottomConfirmSnapshot()).toEqual({ active: null, queued: [] });
  });
});
