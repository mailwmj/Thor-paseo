import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const reportScriptPath = fileURLToPath(new URL("./upstream-report.mjs", import.meta.url));
const hookScriptPath = fileURLToPath(
  new URL("../../.lefthook/pre-push/thor-upstream-markers.mjs", import.meta.url),
);
const ZERO_SHA = "0000000000000000000000000000000000000000";
const PASS_SUMMARY_PATTERN =
  /^upstream-report --check 通过：\d+ 个无标记改动，\d+ 个上游文件删除均已列入欠账清单。\n$/;
const MAX_CONCURRENCY = Math.min(6, availableParallelism());

const isolatedGitEnv = createIsolatedGitEnv();

function createIsolatedGitEnv() {
  const env = { ...process.env };
  for (const key of [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_COMMON_DIR",
  ]) {
    delete env[key];
  }
  return {
    ...env,
    GIT_AUTHOR_NAME: "Thor Test",
    GIT_AUTHOR_EMAIL: "thor-test@example.com",
    GIT_COMMITTER_NAME: "Thor Test",
    GIT_COMMITTER_EMAIL: "thor-test@example.com",
  };
}

function runGit({ cwd, args, input }) {
  return execFileSync("git", args, {
    cwd,
    env: isolatedGitEnv,
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function runNode({ cwd, args, input }) {
  return new Promise((resolveRun, rejectRun) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env: isolatedGitEnv,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.stdin.on("error", (error) => {
      if (error.code !== "EPIPE") rejectRun(error);
    });
    child.on("error", rejectRun);
    child.on("close", (status) => {
      resolveRun({ status, stdout, stderr });
    });
    if (input !== undefined) child.stdin.write(input);
    child.stdin.end();
  });
}

function runReportCheck({ cwd, args = [] }) {
  return runNode({ cwd, args: [reportScriptPath, "--check", ...args] });
}

function runPrePushHook({ cwd, input }) {
  return runNode({ cwd, args: [hookScriptPath], input });
}

function createFixtureRepo() {
  const dir = mkdtempSync(join(tmpdir(), "thor-upstream-report-"));
  try {
    const commonDir = execFileSync("git", ["rev-parse", "--git-common-dir"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();
    const objectsDir = resolve(repoRoot, commonDir, "objects").replaceAll("\\", "/");
    const headSha = execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: repoRoot,
      encoding: "utf8",
    }).trim();

    runGit({ cwd: dir, args: ["init", "--quiet"] });
    writeFileSync(join(dir, ".git", "objects", "info", "alternates"), `${objectsDir}\n`);
    runGit({ cwd: dir, args: ["update-ref", "HEAD", headSha] });
    mkdirSync(join(dir, "scripts", "thor"), { recursive: true });
    writeFileSync(
      join(dir, "scripts", "thor", "upstream-report.mjs"),
      readFileSync(reportScriptPath),
    );
    return { dir, headSha };
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
}

function createCommit({ dir, parentSha, set = {}, remove = [], message = "test commit" }) {
  runGit({ cwd: dir, args: ["read-tree", parentSha] });
  for (const [filePath, content] of Object.entries(set)) {
    const blobSha = runGit({
      cwd: dir,
      args: ["hash-object", "-w", "--stdin"],
      input: content,
    }).trim();
    runGit({
      cwd: dir,
      args: ["update-index", "--add", "--cacheinfo", `100644,${blobSha},${filePath}`],
    });
  }
  for (const filePath of remove) {
    runGit({ cwd: dir, args: ["update-index", "--force-remove", filePath] });
  }
  const treeSha = runGit({ cwd: dir, args: ["write-tree"] }).trim();
  return runGit({
    cwd: dir,
    args: ["commit-tree", treeSha, "-p", parentSha, "-m", message],
  }).trim();
}

const markerCases = [
  {
    key: "plainEdit",
    label: "plain edit without marker",
    addition: "plain upstream edit",
    shouldPass: false,
  },
  {
    key: "authorPrefix",
    label: "prefix letter before THOR",
    addition: "// AUTHOR(test): bypass",
    shouldPass: false,
  },
  {
    key: "underscorePrefix",
    label: "underscore before THOR",
    addition: "// FOO_THOR(test): bypass",
    shouldPass: false,
  },
  {
    key: "commentedMarker",
    label: "commented THOR marker",
    addition: "// THOR(test): reason",
    shouldPass: true,
  },
  {
    key: "lineStartMarker",
    label: "line-start THOR marker",
    addition: "THOR(test): reason",
    shouldPass: true,
  },
];

describe("upstream-report --check and pre-push hook", { concurrency: MAX_CONCURRENCY }, () => {
  let fixtureRepo;
  let commits;

  before(() => {
    fixtureRepo = createFixtureRepo();
    const testingDocContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:docs/testing.md`],
    });
    const claudeDocContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:CLAUDE.md`],
    });
    const headReportSource = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:scripts/thor/upstream-report.mjs`],
    });
    const currentReportSource = readFileSync(reportScriptPath, "utf8");
    const reportWithoutClaude = headReportSource.replace('  "CLAUDE.md",\n', "");
    assert.notEqual(reportWithoutClaude, headReportSource);

    const vitestConfigContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:vitest.config.ts`],
    });
    const paseoPluginContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:scripts/oxlint/paseo-plugin.mjs`],
    });
    const agentsMdContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:AGENTS.md`],
    });
    const oxlintrcContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:.oxlintrc.json`],
    });
    const enI18nContent = runGit({
      cwd: fixtureRepo.dir,
      args: ["show", `${fixtureRepo.headSha}:packages/app/src/i18n/resources/en.ts`],
    });

    const vitestTarget = 'process.env.NODE_ENV = "test";';
    assert.ok(vitestConfigContent.includes(vitestTarget));
    const vitestWithUnmarkedHunk = vitestConfigContent.replace(
      vitestTarget,
      `${vitestTarget}\nprocess.env.THOR_TEST_UNMARKED = "1";`,
    );
    const vitestWithMultiLineUnmarkedHunk = vitestConfigContent.replace(
      vitestTarget,
      `${vitestTarget}\nprocess.env.THOR_TEST_A = "1";\nprocess.env.THOR_TEST_B = "2";`,
    );
    const vitestWithMarkedHunk = vitestConfigContent.replace(
      vitestTarget,
      `${vitestTarget}\n// THOR(test): reason\nprocess.env.THOR_TEST_MARKED = "1";`,
    );
    const vitestWithPureImportAndMarkedLogic =
      'import os from "node:os";\nimport {\n  join,\n  resolve,\n} from "node:path";\n' +
      vitestConfigContent.replace(
        vitestTarget,
        `${vitestTarget}\n// THOR(test): use imported helpers\nvoid resolve(join(os.tmpdir(), "thor"));`,
      );
    const vitestWithMixedImportHunk =
      'import os from "node:os";\nconst leakedTmp = os.tmpdir();\n' + vitestConfigContent;

    const pluginTarget = "Remove the unused unistyles spread exception for ${key}.";
    assert.ok(paseoPluginContent.includes(pluginTarget));
    const pluginEditedInsideMarkedBlock = paseoPluginContent.replace(
      pluginTarget,
      "Remove unused unistyles spread exception for ${key}.",
    );

    const oxlintTarget = '"typeAware": false';
    assert.ok(oxlintrcContent.includes(oxlintTarget));
    const oxlintrcEdited = oxlintrcContent.replace(oxlintTarget, '"typeAware": true');

    // Legacy checker without hunk-flag support: rejects any flag besides --check and --base.
    const legacyCheckerSource = [
      "const argv = process.argv.slice(2);",
      "for (let i = 0; i < argv.length; i += 1) {",
      '  if (argv[i] === "--base") i += 1;',
      '  else if (argv[i] !== "--check") throw new Error(`未知参数：${argv[i]}`);',
      "}",
      'console.log("upstream-report --check 通过：0 个无标记改动，0 个上游文件删除均已列入欠账清单。");',
      "",
    ].join("\n");

    const markerCommits = {};
    for (const { key, label, addition } of markerCases) {
      markerCommits[key] = createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "docs/testing.md": `${testingDocContent}\n${addition}\n` },
        message: label,
      });
    }

    commits = {
      marker: markerCommits,
      deletedTestingDoc: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        remove: ["docs/testing.md"],
        message: "delete unallowlisted upstream file",
      }),
      staleClaudeAllowlist: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "CLAUDE.md": `${claudeDocContent}\n// THOR(test): mark existing debt\n` },
        message: "mark allowlisted file without updating allowlist",
      }),
      markedClaudeDroppedFromAllowlist: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: {
          "CLAUDE.md": `${claudeDocContent}\n// THOR(test): mark CLAUDE.md and drop debt\n`,
          "scripts/thor/upstream-report.mjs": reportWithoutClaude,
        },
        message: "mark CLAUDE.md and remove from allowlist",
      }),
      unmarkedClaudeDroppedFromAllowlist: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "scripts/thor/upstream-report.mjs": reportWithoutClaude },
        message: "drop CLAUDE.md from allowlist without marker",
      }),
      deletedReportClean: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        remove: ["scripts/thor/upstream-report.mjs"],
        message: "remove report script only",
      }),
      deletedReportWithUnmarkedEdit: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "docs/testing.md": `${testingDocContent}\nunmarked edit\n` },
        remove: ["scripts/thor/upstream-report.mjs"],
        message: "remove report script with unmarked upstream edit",
      }),
      unmarkedSecondHunk: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: {
          "vitest.config.ts": vitestWithUnmarkedHunk,
          "scripts/thor/upstream-report.mjs": currentReportSource,
        },
        message: "add unmarked second hunk to marked upstream file",
      }),
      unmarkedMultiLineSecondHunk: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "vitest.config.ts": vitestWithMultiLineUnmarkedHunk },
        message: "add multi-line unmarked second hunk to marked upstream file",
      }),
      markedSecondHunk: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: {
          "vitest.config.ts": vitestWithMarkedHunk,
          "scripts/thor/upstream-report.mjs": currentReportSource,
        },
        message: "add marked second hunk to marked upstream file",
      }),
      editInsideMarkedBlock: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "scripts/oxlint/paseo-plugin.mjs": pluginEditedInsideMarkedBlock },
        message: "edit inside already-marked enclosing Thor block",
      }),
      pureImportAndMarkedLogic: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "vitest.config.ts": vitestWithPureImportAndMarkedLogic },
        message: "add pure import hunk alongside marked logic hunk",
      }),
      mixedImportAndUnmarkedLogic: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: { "vitest.config.ts": vitestWithMixedImportHunk },
        message: "mix import and unmarked logic in one hunk",
      }),
      excludedFilesUnmarkedHunks: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: {
          "AGENTS.md": `${agentsMdContent}\nUnmarked trailing note.\n`,
          ".oxlintrc.json": oxlintrcEdited,
          "packages/app/src/i18n/resources/en.ts": `${enI18nContent}\n// trailing unmarked comment\n`,
        },
        message: "edit md, json, and i18n files far from existing markers",
      }),
      legacyCheckerWithUnmarkedHunk: createCommit({
        dir: fixtureRepo.dir,
        parentSha: fixtureRepo.headSha,
        set: {
          "vitest.config.ts": vitestWithUnmarkedHunk,
          "scripts/thor/upstream-report.mjs": legacyCheckerSource,
        },
        message: "commit shipping legacy checker without hunk check",
      }),
    };
  });

  after(() => {
    if (fixtureRepo) {
      rmSync(fixtureRepo.dir, { recursive: true, force: true });
    }
  });

  test("--check passes on current HEAD", async () => {
    const checkRun = await runReportCheck({ cwd: repoRoot });

    assert.equal(checkRun.status, 0);
    assert.equal(checkRun.stderr, "");
    assert.match(checkRun.stdout, PASS_SUMMARY_PATTERN);
  });

  for (const { key, label, shouldPass } of markerCases) {
    test(`marker boundary: ${label}`, async () => {
      const checkRun = await runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.marker[key]],
      });

      if (shouldPass) {
        assert.equal(checkRun.status, 0);
        assert.equal(checkRun.stderr, "");
        assert.match(checkRun.stdout, PASS_SUMMARY_PATTERN);
      } else {
        assert.equal(checkRun.status, 1);
        assert.match(checkRun.stderr, /upstream-report --check 失败。/);
        assert.match(checkRun.stderr, /- docs\/testing\.md\b/);
      }
    });
  }

  test("unexpected deletion of an unallowlisted upstream file reports DELETED_ALLOWLIST guidance", async () => {
    const checkRun = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--base", commits.deletedTestingDoc],
    });

    assert.equal(checkRun.status, 1);
    assert.match(checkRun.stderr, /upstream-report --check 失败。/);
    assert.match(checkRun.stderr, /DELETED_ALLOWLIST/);
    assert.match(checkRun.stderr, /- docs\/testing\.md\b/);
  });

  test("stale allowlist entry fails when a listed file gains a THOR marker", async () => {
    const checkRun = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--base", commits.staleClaudeAllowlist],
    });

    assert.equal(checkRun.status, 1);
    assert.match(checkRun.stderr, /upstream-report --check 失败。/);
    assert.match(checkRun.stderr, /以下欠账已过期/);
    assert.match(checkRun.stderr, /- CLAUDE\.md\b/);
  });

  test("shallow or unrelated repo missing CHECK_SYNC_POINT reports unshallow guidance", async () => {
    const shallowDir = mkdtempSync(join(tmpdir(), "thor-upstream-shallow-"));
    try {
      runGit({ cwd: shallowDir, args: ["init", "--quiet"] });
      writeFileSync(join(shallowDir, "README.md"), "# unrelated\n");
      runGit({ cwd: shallowDir, args: ["add", "README.md"] });
      runGit({ cwd: shallowDir, args: ["commit", "--quiet", "-m", "initial"] });

      const checkRun = await runReportCheck({ cwd: shallowDir });

      assert.equal(checkRun.status, 1);
      assert.match(checkRun.stderr, /--check 的目标提交必须包含上游同步点/);
      assert.match(checkRun.stderr, /git fetch --unshallow origin/);
    } finally {
      rmSync(shallowDir, { recursive: true, force: true });
    }
  });

  test("pre-push hook uses pushed commit's checker when allowlist debt is legitimately resolved", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: `refs/heads/marked ${commits.markedClaudeDroppedFromAllowlist} refs/heads/marked ${ZERO_SHA}\n`,
    });

    assert.equal(hookRun.status, 0);
    assert.equal(hookRun.stderr, "");
    assert.match(hookRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("pre-push hook uses pushed commit's checker when allowlist shrinks without marker", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: `refs/heads/unmarked ${commits.unmarkedClaudeDroppedFromAllowlist} refs/heads/unmarked ${ZERO_SHA}\n`,
    });

    assert.equal(hookRun.status, 1);
    assert.match(hookRun.stderr, /upstream-report --check 失败。/);
    assert.match(hookRun.stderr, /- CLAUDE\.md\b/);
  });

  test("pre-push hook falls back to worktree checker when pushed commit deletes it (clean commit)", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: `refs/heads/fallback-pass ${commits.deletedReportClean} refs/heads/fallback-pass ${ZERO_SHA}\n`,
    });

    assert.equal(hookRun.status, 0);
    assert.equal(hookRun.stderr, "");
    assert.match(hookRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("pre-push hook falls back to worktree checker when pushed commit deletes it (unmarked edit)", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: `refs/heads/fallback-fail ${commits.deletedReportWithUnmarkedEdit} refs/heads/fallback-fail ${ZERO_SHA}\n`,
    });

    assert.equal(hookRun.status, 1);
    assert.match(hookRun.stderr, /upstream-report --check 失败。/);
    assert.match(hookRun.stderr, /- docs\/testing\.md\b/);
  });

  test("pre-push hook deduplicates identical SHAs across multiple pushed branches", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: [
        `refs/heads/branch-a ${fixtureRepo.headSha} refs/heads/branch-a ${ZERO_SHA}`,
        `refs/heads/branch-b ${fixtureRepo.headSha} refs/heads/branch-b ${ZERO_SHA}`,
        "",
      ].join("\n"),
    });

    assert.equal(hookRun.status, 0);
    assert.equal(hookRun.stderr, "");
    assert.match(hookRun.stdout, PASS_SUMMARY_PATTERN);
    assert.equal(hookRun.stdout.trimEnd().split("\n").length, 1);
  });

  test("pre-push hook ignores branch deletions and non-branch refs", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: [
        `(delete) ${ZERO_SHA} refs/heads/foo ${fixtureRepo.headSha}`,
        `refs/tags/v1 ${commits.marker.plainEdit} refs/tags/v1 ${ZERO_SHA}`,
        "",
      ].join("\n"),
    });

    assert.equal(hookRun.status, 0);
    assert.equal(hookRun.stdout, "");
    assert.equal(hookRun.stderr, "");
  });

  test("--check-hunks requires --check and a ref value", async () => {
    const withoutCheck = await runNode({
      cwd: fixtureRepo.dir,
      args: [reportScriptPath, "--check-hunks", fixtureRepo.headSha],
    });
    assert.equal(withoutCheck.status, 1);
    assert.match(withoutCheck.stderr, /--check-hunks 只能与 --check 一起使用/);

    const missingRef = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--check-hunks"],
    });
    assert.equal(missingRef.status, 1);
    assert.match(missingRef.stderr, /--check-hunks 缺少 <ref> 参数/);
  });

  test("--check-hunks catches a newly added unmarked second hunk in an already-marked upstream file", async () => {
    const [singleLineRun, multiLineRun, fileOnlyRun] = await Promise.all([
      runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.unmarkedSecondHunk, "--check-hunks", fixtureRepo.headSha],
      }),
      runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.unmarkedMultiLineSecondHunk, "--check-hunks", fixtureRepo.headSha],
      }),
      runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.unmarkedSecondHunk],
      }),
    ]);

    assert.equal(singleLineRun.status, 1);
    assert.match(singleLineRun.stderr, /upstream-report --check 失败。/);
    assert.match(singleLineRun.stderr, /THOR\(<主题>\): <为什么>/);
    assert.match(singleLineRun.stderr, /UPSTREAM-PORT\.md §8/);
    assert.match(singleLineRun.stderr, /- vitest\.config\.ts:7\b/);

    assert.equal(multiLineRun.status, 1);
    assert.match(multiLineRun.stderr, /- vitest\.config\.ts:7-8\b/);

    assert.equal(fileOnlyRun.status, 0);
    assert.match(fileOnlyRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("--check-hunks passes when editing lines inside an already-marked enclosing Thor block", async () => {
    const checkRun = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--base", commits.editInsideMarkedBlock, "--check-hunks", fixtureRepo.headSha],
    });

    assert.equal(checkRun.status, 0);
    assert.equal(checkRun.stderr, "");
    assert.match(checkRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("--check-hunks passes once a THOR marker is added right above the second hunk", async () => {
    const checkRun = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--base", commits.markedSecondHunk, "--check-hunks", fixtureRepo.headSha],
    });

    assert.equal(checkRun.status, 0);
    assert.equal(checkRun.stderr, "");
    assert.match(checkRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("--check-hunks allows a pure import hunk paired with a marked logic hunk and rejects mixed logic", async () => {
    const [pureImportRun, mixedImportRun] = await Promise.all([
      runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.pureImportAndMarkedLogic, "--check-hunks", fixtureRepo.headSha],
      }),
      runReportCheck({
        cwd: fixtureRepo.dir,
        args: ["--base", commits.mixedImportAndUnmarkedLogic, "--check-hunks", fixtureRepo.headSha],
      }),
    ]);

    assert.equal(pureImportRun.status, 0);
    assert.equal(pureImportRun.stderr, "");
    assert.match(pureImportRun.stdout, PASS_SUMMARY_PATTERN);

    assert.equal(mixedImportRun.status, 1);
    assert.match(mixedImportRun.stderr, /- vitest\.config\.ts:1-2\b/);
  });

  test("--check-hunks skips .md, .json, and i18n resource files", async () => {
    const checkRun = await runReportCheck({
      cwd: fixtureRepo.dir,
      args: ["--base", commits.excludedFilesUnmarkedHunks, "--check-hunks", fixtureRepo.headSha],
    });

    assert.equal(checkRun.status, 0);
    assert.equal(checkRun.stderr, "");
    assert.match(checkRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("pre-push hook with non-zero remoteSha rejects an unmarked second hunk and accepts it once marked", async () => {
    const [rejectedRun, acceptedRun] = await Promise.all([
      runPrePushHook({
        cwd: fixtureRepo.dir,
        input: `refs/heads/feature ${commits.unmarkedSecondHunk} refs/heads/feature ${fixtureRepo.headSha}\n`,
      }),
      runPrePushHook({
        cwd: fixtureRepo.dir,
        input: `refs/heads/feature ${commits.markedSecondHunk} refs/heads/feature ${fixtureRepo.headSha}\n`,
      }),
    ]);

    assert.equal(rejectedRun.status, 1);
    assert.match(rejectedRun.stderr, /upstream-report --check 失败。/);
    assert.match(rejectedRun.stderr, /- vitest\.config\.ts:7\b/);

    assert.equal(acceptedRun.status, 0);
    assert.equal(acceptedRun.stderr, "");
    assert.match(acceptedRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("pre-push hook stays backward-compatible when pushed commit checker lacks --check-hunks", async () => {
    const hookRun = await runPrePushHook({
      cwd: fixtureRepo.dir,
      input: `refs/heads/legacy ${commits.legacyCheckerWithUnmarkedHunk} refs/heads/legacy ${fixtureRepo.headSha}\n`,
    });

    assert.equal(hookRun.status, 0);
    assert.equal(hookRun.stderr, "");
    assert.match(hookRun.stdout, PASS_SUMMARY_PATTERN);
  });

  test("pre-push hook falls back to origin/main merge-base on new branch push", async () => {
    const branchRepo = createFixtureRepo();
    try {
      runGit({
        cwd: branchRepo.dir,
        args: ["update-ref", "refs/remotes/origin/main", branchRepo.headSha],
      });
      const currentReportSource = readFileSync(reportScriptPath, "utf8");
      const vitestConfigContent = runGit({
        cwd: branchRepo.dir,
        args: ["show", `${branchRepo.headSha}:vitest.config.ts`],
      });
      const newBranchCommit = createCommit({
        dir: branchRepo.dir,
        parentSha: branchRepo.headSha,
        set: {
          "vitest.config.ts": vitestConfigContent.replace(
            'process.env.NODE_ENV = "test";',
            'process.env.NODE_ENV = "test";\nprocess.env.THOR_NEW_BRANCH = "1";',
          ),
          "scripts/thor/upstream-report.mjs": currentReportSource,
        },
        message: "new branch commit with unmarked second hunk",
      });

      const hookRun = await runPrePushHook({
        cwd: branchRepo.dir,
        input: `refs/heads/new-branch ${newBranchCommit} refs/heads/new-branch ${ZERO_SHA}\n`,
      });

      assert.equal(hookRun.status, 1);
      assert.match(hookRun.stderr, /- vitest\.config\.ts:7\b/);
    } finally {
      rmSync(branchRepo.dir, { recursive: true, force: true });
    }
  });
});
