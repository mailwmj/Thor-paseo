/** @vitest-environment jsdom */
import React, { act, createContext, useContext } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const data = vi.hoisted(() => ({
  hosts: [{ serverId: "host", label: "Host" }],
  branches: ["main"] as string[],
}));
vi.mock("@/runtime/host-runtime", () => ({
  useHosts: () => data.hosts,
  useHostRuntimeClient: () => ({}),
  useHostRuntimeIsConnected: () => true,
}));
vi.mock("@/runtime/host-features", () => ({ useHostFeature: () => true }));
vi.mock("@/git/use-status-query", () => ({
  useCheckoutStatusQuery: () => ({ status: { currentBranch: "main" } }),
}));
vi.mock("@/data/query", () => ({ useFetchQuery: () => ({ data: { branches: data.branches } }) }));
vi.mock("@/hooks/use-form-preferences", () => ({
  useFormPreferences: () => ({
    preferences: { isolation: "local" },
    updatePreferences: async () => ({}),
  }),
}));
vi.mock("@/components/host-status-dot", () => ({ HostStatusDot: () => null }));
vi.mock("@/components/ui/density-icon", () => ({ DensityIcon: () => null }));
vi.mock("@/components/ui/press-highlight", () => ({
  PressHighlight: ({ children, onPress }: { children: React.ReactNode; onPress: () => void }) => (
    <button type="button" onClick={onPress}>
      {children}
    </button>
  ),
}));
vi.mock("@/screens/new-workspace/form/icons", () => ({ branchIcon: null, folderIcon: null }));
vi.mock("@/screens/new-workspace/form/field-trigger", () => ({
  FieldTrigger: ({
    value,
    onPress,
    testID,
  }: {
    value: string;
    onPress: () => void;
    testID: string;
  }) => (
    <button type="button" data-testid={testID} onClick={onPress}>
      {value}
    </button>
  ),
}));
vi.mock("../focus/thor-focus-scope", () => ({
  useThorFocusable: () => ({ ref: () => {}, onLayout: () => {} }),
}));
vi.mock("../keys/lower-scroll-sink", () => ({
  LowerScrollView: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/ui/dropdown-menu", () => {
  const context = createContext(false);
  return {
    DropdownMenu: ({ children, open }: { children: React.ReactNode; open: boolean }) => (
      <context.Provider value={open}>{children}</context.Provider>
    ),
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) =>
      useContext(context) ? <div>{children}</div> : null,
    DropdownMenuItem: ({
      children,
      onSelect,
      testID,
    }: {
      children: React.ReactNode;
      onSelect: () => void;
      testID: string;
    }) => (
      <button type="button" data-testid={testID} onClick={onSelect}>
        {children}
      </button>
    ),
  };
});
import { hostProjectFromRoute } from "@/projects/host-project-model";
import { BottomNewWorkspacePage } from "./new-workspace-page";
import { useConsoleTabStore } from "./console-tab-store";

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  data.hosts = [{ serverId: "host", label: "Host" }];
  data.branches = ["main"];
  useConsoleTabStore.getState().reset();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});
function PageFromStore() {
  const entry = useConsoleTabStore((state) => state.newWorkspace);
  return entry ? <BottomNewWorkspacePage entry={entry} /> : null;
}
function mount(withSecondHost = false) {
  const project = hostProjectFromRoute({
    serverId: "host",
    projectId: "project",
    sourceDirectory: "/repo",
  })!;
  if (withSecondHost)
    project.hosts.push({
      serverId: "host-2",
      projectId: "project-2",
      iconWorkingDir: "/repo-2",
      worktreeSupport: "supported",
    });
  useConsoleTabStore.getState().openBottomNewWorkspace({
    serverId: "host",
    project,
    source: "projects",
    sourceFocusId: "row",
  });
  const entry = useConsoleTabStore.getState().newWorkspace!;
  act(() => root.render(<PageFromStore />));
  return entry;
}
function click(id: string) {
  const button = container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement;
  expect(button).not.toBeNull();
  act(() => button.click());
}

describe("bottom new workspace page", () => {
  it("hides a host or branch with only one choice", () => {
    mount();
    expect(container.querySelector('[data-testid="bottom-new-workspace-host"]')).toBeNull();
    expect(container.querySelector('[data-testid="bottom-new-workspace-branch"]')).toBeNull();
    expect(
      container.querySelector('[data-testid="bottom-new-workspace-isolation"]'),
    ).not.toBeNull();
  });
  it("updates the shared setup when the user selects isolation and a branch", () => {
    data.branches = ["main", "feature"];
    const entry = mount();
    click("bottom-new-workspace-isolation");
    click("bottom-new-workspace-isolation-worktree");
    expect(entry.setup.getSnapshot().manualIsolation).toBe("worktree");
    click("bottom-new-workspace-branch");
    click("bottom-new-workspace-branch-feature");
    expect(entry.setup.getSnapshot().pickerSelection.selectedItem).toMatchObject({
      kind: "branch",
      refName: "feature",
    });
  });
  it("shows creation errors on the page", () => {
    mount();
    act(() => useConsoleTabStore.getState().setNewWorkspaceSubmission(false, "offline"));
    expect(container.textContent).toContain("offline");
  });
  it("changes host and clears a branch selected on the previous host", () => {
    data.hosts = [
      { serverId: "host", label: "Host" },
      { serverId: "host-2", label: "Other" },
    ];
    const entry = mount(true);
    act(() =>
      entry.setup.chooseBase({
        kind: "branch",
        name: "main",
        refName: "main",
        accessibilityLabel: "main",
      }),
    );
    click("bottom-new-workspace-host");
    click("bottom-new-workspace-host-host-2");
    expect(useConsoleTabStore.getState().newWorkspace?.serverId).toBe("host-2");
    expect(entry.setup.getSnapshot().pickerSelection.selectedItem).toBeNull();
  });
});
