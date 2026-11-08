/** @vitest-environment jsdom */
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/adaptive-modal-sheet", async () => {
  const { createElement } = await import("react");
  return {
    AdaptiveModalSheet: ({
      children,
      header,
    }: {
      children?: React.ReactNode;
      header: { title: string };
    }) => createElement("div", null, createElement("div", null, header.title), children),
  };
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { BottomConfirmDialogHost } from "./bottom-confirm-dialog-host";
import {
  confirmBottomDialog,
  getBottomConfirmSnapshot,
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
  cleanup();
  const active = getBottomConfirmSnapshot().active;
  // Tests that leave a request open settle it here.
  if (active) settleBottomConfirm(active.id, false);
});

describe("BottomConfirmDialogHost", () => {
  it("settles true from the confirm button and false from cancel", async () => {
    render(<BottomConfirmDialogHost />);

    let first: Promise<boolean>;
    await act(async () => {
      first = confirmBottomDialog(INPUT);
    });
    expect(screen.getByText(INPUT.title)).toBeTruthy();
    fireEvent.click(screen.getByTestId("bottom-confirm-accept"));
    await expect(first!).resolves.toBe(true);

    let second: Promise<boolean>;
    await act(async () => {
      second = confirmBottomDialog(INPUT);
    });
    fireEvent.click(screen.getByTestId("bottom-confirm-cancel"));
    await expect(second!).resolves.toBe(false);
  });

  it("settles an open request false when the host unmounts", async () => {
    const { unmount } = render(<BottomConfirmDialogHost />);
    let pending: Promise<boolean>;
    await act(async () => {
      pending = confirmBottomDialog(INPUT);
    });

    unmount();

    await expect(pending!).resolves.toBe(false);
  });
});
