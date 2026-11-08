import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createKeyboardActionDispatcher } from "./keyboard-action-dispatcher";
import {
  KeyboardActionDispatcherProvider,
  useKeyboardActionDispatcher,
} from "./keyboard-action-dispatcher-context";

function readDispatcher(dispatcher?: ReturnType<typeof createKeyboardActionDispatcher>) {
  const received: ReturnType<typeof createKeyboardActionDispatcher>[] = [];
  function Consumer() {
    received.push(useKeyboardActionDispatcher());
    return null;
  }
  renderToStaticMarkup(
    <KeyboardActionDispatcherProvider dispatcher={dispatcher}>
      <Consumer />
    </KeyboardActionDispatcherProvider>,
  );
  return received[0]!;
}

describe("keyboard dispatcher provider", () => {
  it("dispatches from a second root to a handler registered through the first root", () => {
    const dispatcher = createKeyboardActionDispatcher();
    const upper = readDispatcher(dispatcher);
    const lower = readDispatcher(dispatcher);
    const actions: string[] = [];
    const detach = upper.registerHandler({
      handlerId: "upper-workspace",
      actions: ["workspace.tab.navigate-relative"],
      enabled: true,
      priority: 1,
      handle: (action) => {
        actions.push(action.id);
        return true;
      },
    });
    expect(
      lower.dispatch({ id: "workspace.tab.navigate-relative", scope: "workspace", delta: 1 }),
    ).toBe(true);
    expect(actions).toEqual(["workspace.tab.navigate-relative"]);
    detach();
    expect(
      lower.dispatch({ id: "workspace.tab.navigate-relative", scope: "workspace", delta: 1 }),
    ).toBe(false);
  });

  it("keeps uninjected roots isolated", () => {
    const upper = readDispatcher();
    const lower = readDispatcher();
    upper.registerHandler({
      handlerId: "upper-workspace",
      actions: ["workspace.agent.new"],
      enabled: true,
      priority: 1,
      handle: () => true,
    });
    expect(upper.dispatch({ id: "workspace.agent.new", scope: "workspace" })).toBe(true);
    expect(lower.dispatch({ id: "workspace.agent.new", scope: "workspace" })).toBe(false);
  });
});
