/** @vitest-environment jsdom */
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedDiffFile } from "@getpaseo/protocol/messages";

// The change-kind icon pulls lucide icons the shared test stub does not carry; it draws no text.
vi.mock("@/components/file-change-icon", () => ({ FileChangeIcon: () => null }));

import { ChangedFilesTree } from "./changed-files-tree";

beforeEach(() => {
  vi.stubGlobal("React", React);
});

afterEach(() => cleanup());

const files: ParsedDiffFile[] = [
  {
    path: "src/alpha.ts",
    isNew: false,
    isDeleted: false,
    additions: 4,
    deletions: 1,
    hunks: [
      {
        oldStart: 1,
        oldCount: 1,
        newStart: 1,
        newCount: 4,
        lines: [
          { type: "add", content: "const secretHunkBody = 1;" },
          { type: "remove", content: "const removedHunkBody = 2;" },
        ],
      },
    ],
  },
  {
    path: "src/beta.ts",
    isNew: true,
    isDeleted: false,
    additions: 2,
    deletions: 0,
    hunks: [],
  },
];

const workingMode = { kind: "working" as const };
const noFolders: string[] = [];
const noop = () => {};

describe("ChangedFilesTree, the tree presentation of the changes surface", () => {
  it("lists file names with their counts and carries no diff body", () => {
    const { container } = render(
      <ChangedFilesTree
        files={files}
        mode={workingMode}
        onSelectFile={noop}
        collapsedFolderPaths={noFolders}
        onCollapsedFolderPathsChange={noop}
      />,
    );
    const text = container.textContent ?? "";
    expect(text).toContain("alpha.ts");
    expect(text).toContain("beta.ts");
    expect(text).toContain("+4");
    expect(text).toContain("-1");
    expect(text).not.toContain("secretHunkBody");
    expect(text).not.toContain("removedHunkBody");
  });
});
