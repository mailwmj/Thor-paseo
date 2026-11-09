/** @vitest-environment jsdom */
import React from "react";
import { Dimensions } from "react-native";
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
  /** The detents the host asked for; `undefined` means the sheet's own default. */
  snapPoints?: string[];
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
    footer?: React.ReactNode;
    snapPoints?: string[];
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
    record.snapPoints = props.snapPoints;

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
      props.footer,
    );
  }

  return { AdaptiveModalSheet: FakeSheet };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import {
  BottomConfirmDialogHost,
  confirmSheetHeightDp,
  confirmSheetSnapPercent,
} from "./bottom-confirm-dialog-host";
import {
  confirmBottomDialog,
  getBottomConfirmSnapshot,
  resetBottomConfirmDialogs,
} from "./bottom-confirm-dialog";
import { thorFocus } from "../focus/focus-store";

const STRUCTURED = {
  title: "提交",
  message: "thor · main → origin/main\n3 files changed\nauto message",
  bodyLines: ["thor · main → origin/main", "3 files changed", "auto message"],
  confirmLabel: "提交",
  cancelLabel: "取消",
};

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
  thorFocus.reset();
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

  it("holds the cross for as long as the sheet is up, starting on Ⓐ and ending on Ⓐ (card S-12)", async () => {
    render(<BottomConfirmDialogHost />);
    let answer!: Promise<boolean>;
    act(() => {
      answer = confirmBottomDialog(STRUCTURED);
    });

    // A sheet is presented above the page: the cross belongs to it, and the pad's A is its confirm.
    expect(thorFocus.hasTrap()).toBe(true);
    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("bottom-confirm-accept-focus");
    // The ring is drawn by a layer inside the sheet, above the sheet's own panel (card R1-02: 27e).
    // The root scope's layer is behind the sheet, so nothing the sheet draws may be the only ring.
    const dialog = screen.getByTestId("bottom-confirm-dialog");
    expect(dialog.querySelector('[data-testid="thor-focus-ring-layer"]')).not.toBeNull();
    act(() => thorFocus.activate());
    expect(getBottomConfirmSnapshot().active).toBeNull();

    act(() => latestSheet().teardown());
    await expect(answer).resolves.toBe(true);
    // Teardown gives the page its cross back.
    expect(thorFocus.hasTrap()).toBe(false);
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

  it("draws a structured request as a title row, lines and the keyed action bar", () => {
    render(<BottomConfirmDialogHost />);
    act(() => {
      confirmBottomDialog(STRUCTURED);
    });

    // Card S-07: no upstream sheet header (so no second close button), a 44dp close in our own row,
    // one line per piece of information, and Ⓑ/Ⓐ on the two buttons.
    expect(screen.queryByTestId("sheet-header-back")).toBeNull();
    expect(screen.getByText(STRUCTURED.bodyLines[0])).toBeTruthy();
    expect(screen.getByText(STRUCTURED.bodyLines[2])).toBeTruthy();
    expect(screen.getByTestId("bottom-confirm-close")).toBeTruthy();
    expect(screen.getByTestId("key-hint-B")).toBeTruthy();
    expect(screen.getByTestId("key-hint-A")).toBeTruthy();
    expect(screen.getByTestId("bottom-confirm-accept").textContent).toContain("提交");
    expect(screen.getByTestId("bottom-confirm-cancel").textContent).toContain("取消");
  });

  it("sizes a structured sheet to its content instead of the 65% detent", () => {
    const sheetHeight = confirmSheetHeightDp(3);
    // ~220dp for a three-line commit confirmation, which is a bit under half of the 468dp screen.
    expect(sheetHeight).toBeGreaterThan(210);
    expect(sheetHeight).toBeLessThan(230);
    expect(confirmSheetSnapPercent(3, 468.3)).toBeLessThan(65);
    // Two lines are shorter than three; a page of lines stops at the sheet's own ceiling.
    expect(confirmSheetSnapPercent(2, 468.3)).toBeLessThan(confirmSheetSnapPercent(3, 468.3));
    expect(confirmSheetSnapPercent(40, 468.3)).toBe(90);

    render(<BottomConfirmDialogHost />);
    act(() => {
      confirmBottomDialog(STRUCTURED);
    });
    expect(latestSheet().snapPoints).toHaveLength(1);
    expect(latestSheet().snapPoints?.[0]).toBe(
      `${confirmSheetSnapPercent(3, Dimensions.get("window").height)}%`,
    );
  });

  it("settles a structured request from the close button and from the keyed buttons", async () => {
    render(<BottomConfirmDialogHost />);

    let dismissed!: Promise<boolean>;
    act(() => {
      dismissed = confirmBottomDialog(STRUCTURED);
    });
    fireEvent.click(screen.getByTestId("bottom-confirm-close"));
    act(() => latestSheet().teardown());
    await expect(dismissed).resolves.toBe(false);

    let accepted!: Promise<boolean>;
    act(() => {
      accepted = confirmBottomDialog(STRUCTURED);
    });
    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    act(() => latestSheet().teardown());
    await expect(accepted).resolves.toBe(true);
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
