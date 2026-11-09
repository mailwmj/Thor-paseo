/** @vitest-environment jsdom */
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TOP_TAB_FLASH_MS, requestTopTabFlash, useTopTabFlash, useTopTabFlashStore } from "./flash";

vi.stubGlobal("React", React);
vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);

function FlashProbe({ serverId, agentId }: { serverId: string; agentId: string }) {
  const flashing = useTopTabFlash(serverId, agentId);
  return <span>{flashing ? "flashing" : "idle"}</span>;
}

describe("upper tab flash", () => {
  let root: Root | null = null;
  let container: HTMLElement | null = null;

  beforeEach(() => {
    vi.useFakeTimers();
    useTopTabFlashStore.getState().reset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    container?.remove();
    container = null;
    vi.useRealTimers();
  });

  function render(serverId: string, agentId: string) {
    act(() => {
      root?.render(<FlashProbe serverId={serverId} agentId={agentId} />);
    });
  }

  it("flashes the tab the lower screen pointed at, then stops", () => {
    render("srv-1", "ag-1");
    expect(container?.textContent).toBe("idle");

    act(() => requestTopTabFlash({ serverId: "srv-1", agentId: "ag-1" }));
    expect(container?.textContent).toBe("flashing");

    act(() => vi.advanceTimersByTime(TOP_TAB_FLASH_MS - 1));
    expect(container?.textContent).toBe("flashing");

    act(() => vi.advanceTimersByTime(1));
    expect(container?.textContent).toBe("idle");
  });

  it("leaves every other tab alone", () => {
    render("srv-1", "ag-2");
    act(() => requestTopTabFlash({ serverId: "srv-1", agentId: "ag-1" }));
    expect(container?.textContent).toBe("idle");
  });

  it("flashes again when the same agent is requested twice", () => {
    render("srv-1", "ag-1");
    act(() => requestTopTabFlash({ serverId: "srv-1", agentId: "ag-1" }));
    act(() => vi.advanceTimersByTime(TOP_TAB_FLASH_MS));
    expect(container?.textContent).toBe("idle");

    act(() => requestTopTabFlash({ serverId: "srv-1", agentId: "ag-1" }));
    expect(container?.textContent).toBe("flashing");
  });
});
