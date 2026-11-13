/** @vitest-environment jsdom */
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { THOR_BOTTOM } from "../shared/thor-ui";

vi.mock("react-i18next", async (importOriginal) => {
  const actual = (await importOriginal()) as Record<string, unknown>;
  return { ...actual, useTranslation: () => ({ t: (key: string) => key }) };
});

import { ConsolePageHeader } from "./console-page-header";

const noop = () => {};
const trailingSlot = <span data-testid="header-trailing" />;

afterEach(() => {
  cleanup();
});

describe("ConsolePageHeader", () => {
  it("is pageHeaderHeight tall and carries the 1px baseline", () => {
    render(<ConsolePageHeader title="Files" onBack={noop} testID="header" />);
    const header = screen.getByTestId("header");
    expect(parseFloat(header.style.height)).toBe(THOR_BOTTOM.pageHeaderHeight);
    expect(header.style.borderBottomWidth).not.toBe("");
  });

  it("gives the back button a full touch target", () => {
    render(<ConsolePageHeader title="Files" onBack={noop} backTestID="header-back" />);
    const back = screen.getByTestId("header-back");
    expect(parseFloat(back.style.width)).toBe(THOR_BOTTOM.minTarget);
    expect(parseFloat(back.style.height)).toBe(THOR_BOTTOM.minTarget);
  });

  it("shows the page title and reports the back press", () => {
    const onBack = vi.fn();
    render(<ConsolePageHeader title="Git" onBack={onBack} backTestID="header-back" />);
    expect(screen.getByText("Git")).toBeTruthy();
    fireEvent.click(screen.getByTestId("header-back"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("draws the trailing slot only when the page passes one", () => {
    render(<ConsolePageHeader title="Git" onBack={noop} />);
    expect(screen.queryByTestId("header-trailing")).toBeNull();
    cleanup();

    render(<ConsolePageHeader title="Git" onBack={noop} trailing={trailingSlot} />);
    expect(screen.getByTestId("header-trailing")).toBeTruthy();
  });
});
