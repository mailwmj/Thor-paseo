/** @vitest-environment jsdom */
import React from "react";
import { Dimensions } from "react-native";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePadBindingStore } from "../keys/pad-binding-store";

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
  /** Whether the host drew the sheet's own action bar instead of putting its buttons in the body. */
  hasFooter: boolean;
}

const sheetLog = vi.hoisted(() => ({ instances: [] as FakeSheetInstance[], mounts: 0 }));

/** What each button was drawn with, for the props that never reach the DOM (card R2-03's hit area). */
const buttonProps = vi.hoisted(() => new Map<string, { variant?: string; hitSlop?: unknown }>());

vi.mock("@/components/ui/button", async () => {
  const actual =
    await vi.importActual<typeof import("@/components/ui/button")>("@/components/ui/button");
  const { createElement } = await import("react");
  return {
    ...actual,
    Button: (props: React.ComponentProps<typeof actual.Button>) => {
      if (props.testID) {
        buttonProps.set(props.testID, { variant: props.variant, hitSlop: props.hitSlop });
      }
      return createElement(actual.Button, props);
    },
  };
});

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
    contextBridge?: ((content: React.ReactNode) => React.ReactNode) | null;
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
        hasFooter: props.footer != null,
      };
      instance.current = record;
    }
    const record = instance.current;
    record.title = props.header?.title ?? "";
    record.snapPoints = props.snapPoints;
    record.hasFooter = props.footer != null;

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
      // `@gorhom/portal` is not a React portal: the content resolves its contexts where the host
      // renders it, which is why the sheet has a bridge at all. A fake that kept the caller's
      // context would hide every bug this file is about (card R2-03).
      props.contextBridge ? props.contextBridge(props.children) : props.children,
      // The footer is a box of its own, so a test can tell the sheet's action bar from buttons the
      // body draws. The sheet draws it outside the body bridge, as gorhom does.
      props.footer == null
        ? null
        : createElement("div", { "data-testid": "sheet-footer" }, props.footer),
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

/** Both buttons are drawn by the sheet's footer, not by the body above it. */
function expectActionBar() {
  const footer = screen.getByTestId("sheet-footer");
  expect(footer.querySelector('[data-testid="bottom-confirm-cancel"]')).not.toBeNull();
  expect(footer.querySelector('[data-testid="bottom-confirm-accept"]')).not.toBeNull();
}

beforeEach(() => {
  sheetLog.instances.length = 0;
  sheetLog.mounts = 0;
  buttonProps.clear();
});

afterEach(() => {
  cleanup();
  resetBottomConfirmDialogs();
  thorFocus.reset();
});

describe("BottomConfirmDialogHost", () => {
  it("hangs both buttons on the compact action bar, with a hit area as tall as the bar (card R2-03)", () => {
    render(<BottomConfirmDialogHost />);
    act(() => {
      confirmBottomDialog(STRUCTURED);
    });

    // The sheet's own bar, not a row inside its body: 44dp with the buttons on its right end.
    expect(latestSheet().hasFooter).toBe(true);
    expectActionBar();
    const cancel = buttonProps.get("bottom-confirm-cancel");
    const accept = buttonProps.get("bottom-confirm-accept");
    // "Ⓑ 取消" is the lightest action on the bar; "Ⓐ 提交" keeps the accent.
    expect(cancel?.variant).toBe("ghost");
    expect(accept?.variant).toBe("default");
    // 32dp buttons whose hit area reaches the bar's full 44dp, 8dp to either side.
    expect(cancel?.hitSlop).toEqual({ top: 6, bottom: 6, left: 8, right: 8 });
    expect(accept?.hitSlop).toEqual({ top: 6, bottom: 6, left: 8, right: 8 });
  });

  it("gives a message-only request the same bar instead of buttons in its body (card R2-03)", () => {
    render(<BottomConfirmDialogHost />);
    act(() => {
      confirmBottomDialog(INPUT);
    });

    expect(latestSheet().hasFooter).toBe(true);
    expectActionBar();
    expect(buttonProps.get("bottom-confirm-cancel")?.variant).toBe("ghost");
    // A destructive request keeps the destructive tone instead of the plain accent.
    expect(buttonProps.get("bottom-confirm-accept")?.variant).toBe("destructive");
    expect(buttonProps.get("bottom-confirm-accept")?.hitSlop).toEqual({
      top: 6,
      bottom: 6,
      left: 8,
      right: 8,
    });
  });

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

  it("walks Ⓐ → Ⓑ on the sheet's own buttons and presses what the ring is on (card R2-03)", async () => {
    render(<BottomConfirmDialogHost />);
    let answer!: Promise<boolean>;
    act(() => {
      answer = confirmBottomDialog(STRUCTURED);
    });

    // jsdom never lays anything out, so the two buttons are handed the geometry the sheet lays out:
    // Ⓑ to the left of Ⓐ, both on the action bar's line.
    act(() => {
      thorFocus.setRect("bottom-confirm-cancel-focus", { x: 353, y: 431, width: 82, height: 32 });
      thorFocus.setRect("bottom-confirm-accept-focus", { x: 444, y: 431, width: 82, height: 32 });
    });

    act(() => thorFocus.move("down"));
    expect(thorFocus.getSnapshot().focusedId).toBe("bottom-confirm-accept-focus");
    act(() => thorFocus.move("left"));
    expect(thorFocus.getSnapshot().focusedId).toBe("bottom-confirm-cancel-focus");
    act(() => thorFocus.move("right"));
    expect(thorFocus.getSnapshot().focusedId).toBe("bottom-confirm-accept-focus");

    act(() => thorFocus.activate());
    expect(getBottomConfirmSnapshot().active).toBeNull();
    act(() => latestSheet().teardown());
    await expect(answer).resolves.toBe(true);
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
    // 24dp handle + 48dp title + three 24dp lines + 12dp gap + the 44dp action bar = 200dp, a bit
    // under half of the 468dp screen.
    expect(sheetHeight).toBe(200);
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

  it("displays swapped physical A/B letters on dialog buttons when swapAB is enabled", () => {
    usePadBindingStore.getState().setSwapAB(true);
    try {
      render(<BottomConfirmDialogHost />);
      act(() => {
        confirmBottomDialog(STRUCTURED);
      });

      expect(screen.getByTestId("key-hint-B").textContent).toBe("A");
      expect(screen.getByTestId("key-hint-A").textContent).toBe("B");
    } finally {
      usePadBindingStore.getState().resetAll();
    }
  });
});
