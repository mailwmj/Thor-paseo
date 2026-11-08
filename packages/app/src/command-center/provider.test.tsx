import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CommandCenterContribution, CommandCenterContributionSnapshot } from "./contributions";
import { CommandCenterProvider, useCommandCenterContributions } from "./provider";
import { createCommandCenterRegistry, type CommandCenterRegistry } from "./registry";

function readContributions(registry?: CommandCenterRegistry) {
  const received: CommandCenterContributionSnapshot[] = [];
  function Consumer() {
    received.push(useCommandCenterContributions());
    return null;
  }
  renderToStaticMarkup(
    <CommandCenterProvider registry={registry}>
      <Consumer />
    </CommandCenterProvider>,
  );
  return received[0]!.contributions;
}

describe("command center provider", () => {
  it("exposes the same registered commands in two injected roots", () => {
    const registry = createCommandCenterRegistry();
    let runs = 0;
    const action: CommandCenterContribution = {
      id: "next",
      group: "Workspace",
      groupRank: 0,
      rank: 0,
      keywords: [],
      visibility: "always",
      presentation: { kind: "action", title: "Next tab" },
      run: () => {
        runs += 1;
      },
    };
    const owner = { sourceId: "upper", token: Symbol() };
    registry.replace({ owner, contributions: [action] });
    expect(readContributions(registry).map((entry) => entry.id)).toEqual(["upper:next"]);
    const lower = readContributions(registry);
    lower[0]!.run();
    expect(runs).toBe(1);
    registry.remove(owner);
    expect(readContributions(registry)).toEqual([]);
  });

  it("starts uninjected roots with their own empty registry", () => {
    expect(readContributions()).toEqual([]);
    expect(readContributions()).toEqual([]);
  });
});
