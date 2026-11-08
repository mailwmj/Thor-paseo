/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface FakeSheetInstance {
  id: number;
  presents: number;
  dismisses: number;
  title: string;
  /** Gorhom's dismissal path: the sheet leaves its index, then teardown reports it. */
  userClose(): void;
  /** Only the teardown half, for animation-end and replay cases. */
  teardown(): void;
  /** A callback from this sheet arriving after its request already settled. */
  lateClose(): void;
  lateDismiss(): void;
}

const sheetLog = vi.hoisted(() => ({ instances: [] as FakeSheetInstance[], mounts: 0 }));

/**
 * A stand-in for `AdaptiveModalSheet`'s compact branch, driven by the real visibility tracker:
 * the sheet asks its controller to appear, gorhom reports the index and the teardown, and the
 * tracker turns those into the `onClose` / `onDismiss` the host sees.
 */
vi.mock("@/components/adaptive-modal-sheet", async () => {
  const { createElement, useEffect, useRef } = await import("react");
  const { useIsolatedBottomSheetVisibility } =
    await import("@/components/ui/isolated-bottom-sheet-modal");

  interface Props {
    visible: boolean;
    onClose: () => void;
    onDismiss?: () => void;
    header?: { title: string };
    children?: React.ReactNode;
    testID?: string;
  }

  function FakeSheet(props: Props) {
    const latest = useRef(props);
    latest.current = props;
    const { sheetRef, handleSheetChange, handleSheetDismiss } = useIsolatedBottomSheetVisibility({
      visible: props.visible,
      onClose: () => latest.current.onClose(),
    });
    const instance = useRef<FakeSheetInstance | null>(null);
    if (!instance.current) {
      const record: FakeSheetInstance = {
        id: ++sheetLog.mounts,
        presents: 0,
        dismisses: 0,
        title: props.header?.title ?? "",
        userClose() {
          handleSheetChange(-1);
          record.teardown();
        },
        teardown() {
          handleSheetDismiss();
          latest.current.onDismiss?.();
        },
        lateClose() {
          latest.current.onClose();
        },
        lateDismiss() {
          latest.current.onDismiss?.();
        },
      };
      instance.current = record;
    }
    const record = instance.current;
    record.title = props.header?.title ?? "";

    useEffect(() => {
      // A gorhom sheet presents when the tracker asks it to; the sheet reports the result back.
      // Only the two calls the tracker makes are needed; the rest of gorhom's handle is unused.
      sheetRef({
        present: () => {
          record.presents += 1;
          handleSheetChange(0);
        },
        dismiss: () => {
          record.dismisses += 1;
        },
      } as unknown as Parameters<typeof sheetRef>[0]);
      sheetLog.instances.push(record);
      return () => sheetRef(null);
    }, [handleSheetChange, sheetRef, record]);

    return createElement(
      "div",
      { "data-testid": props.testID, "data-visible": props.visible },
      props.header?.title,
      props.children,
    );
  }

  return { AdaptiveModalSheet: FakeSheet };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { BottomConfirmDialogHost } from "./bottom-confirm-dialog-host";
import {
  confirmBottomDialog,
  getBottomConfirmSnapshot,
  resetBottomConfirmDialogs,
} from "./bottom-confirm-dialog";

const INPUT = {
  title: "Archive subagent?",
  message: "Remove this subagent from the track.",
  confirmLabel: "Archive",
  cancelLabel: "Cancel",
  destructive: true,
};

function latestSheet(): FakeSheetInstance {
  const instance = sheetLog.instances.at(-1);
  if (!instance) throw new Error("no sheet has mounted");
  return instance;
}

/** Opens the sheet queue with two requests and returns both promises. */
function queueTwo(): [Promise<boolean>, Promise<boolean>] {
  let first!: Promise<boolean>;
  let second!: Promise<boolean>;
  act(() => {
    first = confirmBottomDialog(INPUT);
    second = confirmBottomDialog({ ...INPUT, title: "Detach subagent?" });
  });
  return [first, second];
}

beforeEach(() => {
  sheetLog.instances.length = 0;
  sheetLog.mounts = 0;
});

afterEach(() => {
  cleanup();
  resetBottomConfirmDialogs();
});

describe("BottomConfirmDialogHost", () => {
  it("settles true from the confirm button and false from cancel", async () => {
    render(<BottomConfirmDialogHost />);

    let first!: Promise<boolean>;
    act(() => {
      first = confirmBottomDialog(INPUT);
    });
    expect(screen.getByText(INPUT.title)).toBeTruthy();
    expect(latestSheet().presents).toBe(1);

    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    expect(latestSheet().dismisses).toBe(1);
    act(() => latestSheet().teardown());
    await expect(first).resolves.toBe(true);

    let second!: Promise<boolean>;
    act(() => {
      second = confirmBottomDialog(INPUT);
    });
    fireEvent.click(screen.getByTestId("bottom-confirm-cancel"));
    act(() => latestSheet().teardown());
    await expect(second).resolves.toBe(false);
  });

  it("waits for the first sheet to dismiss before presenting the next request", async () => {
    render(<BottomConfirmDialogHost />);
    const [first, second] = queueTwo();
    expect(latestSheet().title).toBe(INPUT.title);

    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    await expect(first).resolves.toBe(true);

    // The first sheet is animating out: its request is still the one drawn, and the next one has
    // not presented into a sheet that is already gone.
    expect(latestSheet().dismisses).toBe(1);
    expect(screen.queryByText("Detach subagent?")).toBeNull();
    expect(getBottomConfirmSnapshot().active?.input.title).toBe("Detach subagent?");

    const sheetCountBefore = sheetLog.instances.length;
    act(() => latestSheet().teardown());

    expect(sheetLog.instances.length).toBe(sheetCountBefore + 1);
    expect(latestSheet().title).toBe("Detach subagent?");
    expect(latestSheet().presents).toBe(1);
    expect(screen.getByText("Detach subagent?")).toBeTruthy();

    fireEvent.click(screen.getByTestId("bottom-confirm-cancel"));
    act(() => latestSheet().teardown());
    await expect(second).resolves.toBe(false);
  });

  it("presents the next request after a backdrop, swipe or Back close", async () => {
    render(<BottomConfirmDialogHost />);
    const [first, second] = queueTwo();
    const firstSheet = latestSheet();

    // Gorhom reports the same sequence for all three: the sheet leaves its index, then teardown.
    act(() => firstSheet.userClose());

    await expect(first).resolves.toBe(false);
    expect(getBottomConfirmSnapshot().active?.input.title).toBe("Detach subagent?");
    // `userClose` is the dismissal completing, so the next request is already on screen.
    expect(latestSheet().id).not.toBe(firstSheet.id);
    expect(latestSheet().title).toBe("Detach subagent?");
    expect(latestSheet().presents).toBe(1);

    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    act(() => latestSheet().teardown());
    await expect(second).resolves.toBe(true);
  });

  it("ignores late callbacks from a request that already settled", async () => {
    render(<BottomConfirmDialogHost />);
    const [first, second] = queueTwo();
    const firstSheet = latestSheet();

    act(() => firstSheet.userClose());
    await expect(first).resolves.toBe(false);
    const current = latestSheet();

    // A replayed teardown and a close callback from the previous sheet both arrive late.
    act(() => {
      firstSheet.teardown();
      firstSheet.lateClose();
      firstSheet.lateDismiss();
    });

    expect(latestSheet().id).toBe(current.id);
    expect(current.dismisses).toBe(0);
    expect(screen.getByText("Detach subagent?")).toBeTruthy();
    expect(getBottomConfirmSnapshot().active?.input.title).toBe("Detach subagent?");

    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    act(() => latestSheet().teardown());
    await expect(second).resolves.toBe(true);
  });

  it("settles an open request false when the host unmounts", async () => {
    const { unmount } = render(<BottomConfirmDialogHost />);
    let pending!: Promise<boolean>;
    act(() => {
      pending = confirmBottomDialog(INPUT);
    });

    unmount();

    await expect(pending).resolves.toBe(false);
    expect(getBottomConfirmSnapshot()).toEqual({ active: null, queued: [] });
  });
});
