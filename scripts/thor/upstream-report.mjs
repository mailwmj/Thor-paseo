#!/usr/bin/env node
// 上游盘点（移植卡用）：跑一次就知道当前分支和 `upstream/main` 分叉多远、Thor 改过哪些上游文件、
// 哪些改动漏了 THOR 标记。
//
// 用法（仓库任意 worktree 内）：
//   node scripts/thor/upstream-report.mjs                 # 默认 HEAD vs upstream/main
//   node scripts/thor/upstream-report.mjs --base origin/main   # 开移植卡之前先看主线和上游的分叉
//   node scripts/thor/upstream-report.mjs --check             # 检查无标记文件是否都在欠账清单
//   node scripts/thor/upstream-report.mjs --check --check-hunks <ref>  # 额外检查自 <ref> 以来改动的每个代码块
//
// 普通盘点前先更新相关远端；--check 默认使用本地历史里的 CHECK_SYNC_POINT。
// 注意：输出里只有 ref 名和仓库内路径，不打印远端 URL（URL 带账号）。

import { execFileSync } from "node:child_process";

// Thor 自己的目录：整目录都是 Thor 的，不需要 THOR 标记，也不参与上游冲突盘点。
const THOR_DIRS = [
  "packages/app/src/dual-screen/",
  "packages/app/modules/paseo-dual-display/",
  "scripts/thor/",
  "docs/thor/",
  "thor-results/",
];

const MARKER = /(?:^|[^\p{L}\p{N}_])THOR\(/u;
const DIFF_HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;
const SINGLE_LINE_IMPORT =
  /^import\s+(?:["'][^"']+["']|[^;]+\bfrom\s+["'][^"']+["'](?:\s+(?:with|assert)\s+\{[^}]*\})?|[\w.*]+(?:\s+as\s+[\w$]+)?)\s*;?$/;
const MULTILINE_IMPORT_START = /^import\s+(?:type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)$/;
const MULTILINE_IMPORT_END =
  /^([^}]*)\}\s*from\s+["'][^"']+["'](?:\s+(?:with|assert)\s+\{[^}]*\})?\s*;?$/;
const IMPORT_SPECIFIER = /^(?:type\s+)?(?:[\w$]+|["'][^"']+["'])(?:\s+as\s+[\w$]+)?$/;

// Upstream parent of the Thor sync merge 28c25f3b4. Update alongside the debt lists
// after the next sync, so an older local upstream ref cannot resurrect upstream-only edits.
const CHECK_SYNC_POINT = "63ea3e55618ab0849cf0a45d5fee02f509b58c73";

// Burn down these exceptions when a marker is added, the upstream file is restored, or
// a sync makes the exception unnecessary. Keep deletions separate from unmarked edits.
const UNMARKED_ALLOWLIST = new Set([
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "README.ja.md",
  "README.ko.md",
  "README.md",
  "README.zh-CN.md",
  "docs/architecture.md",
  "docs/glossary.md",
  "docs/i18n.md",
  "docs/markdown-renderer.md",
  "docs/menus.md",
  "docs/mobile-testing.md",
  "docs/protocol-compatibility.md",
  "docs/terminal-performance.md",
  "docs/timeline-sync.md",
  "docs/unistyles.md",
  "packages/app/src/command-center/workspace-contributions.test.ts",
  "packages/app/src/components/retained-panel.tsx",
  "packages/app/src/data/provider-snapshot-cache.test.ts",
  "packages/app/src/data/provider-snapshot-cache.ts",
  "packages/app/src/desktop/browser/panel.tsx",
  "packages/app/src/hooks/use-dictation.shared.ts",
  "packages/app/src/hooks/use-dictation.ts",
  "packages/app/src/screens/settings/voice/voice-page.tsx",
]);

const DELETED_ALLOWLIST = new Set([
  ".agents/skills/release-beta/SKILL.md",
  ".agents/skills/release-stable/SKILL.md",
  ".claude/skills/store-screenshots/SKILL.md",
  ".github/FUNDING.yml",
  ".github/ISSUE_TEMPLATE/bug-report.yml",
  ".github/ISSUE_TEMPLATE/config.yml",
  ".github/PULL_REQUEST_TEMPLATE.md",
  "docker/Dockerfile.agents.example",
  "docker/README.md",
  "docker/base/Dockerfile",
  "docker/base/rootfs/usr/local/bin/paseo-docker-entrypoint",
  "docker/docker-compose.example.yml",
  "docs/ad-hoc-daemon-testing.md",
  "docs/agent-lifecycle.md",
  "docs/agent-stream-performance.md",
  "docs/android.md",
  "docs/browser-capture-harness.md",
  "docs/connected-hosts.md",
  "docs/custom-providers.md",
  "docs/data-model.md",
  "docs/development.md",
  "docs/docker.md",
  "docs/file-observation.md",
  "docs/forge-providers.md",
  "docs/hub.md",
  "docs/opencode-global-event-baseline.md",
  "docs/permissions.md",
  "docs/plugins.md",
  "docs/product.md",
  "docs/providers.md",
  "docs/qa-evidence/foreign-agent-tabs/after.png",
  "docs/qa-evidence/foreign-agent-tabs/before.png",
  "docs/qa-evidence/question-response-retry/after.png",
  "docs/qa-evidence/question-response-retry/before.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-compact.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-dark.png",
  "docs/qa-evidence/sidebar-empty-state-card/after-light.png",
  "docs/qa-evidence/sidebar-empty-state-card/before-dark.png",
  "docs/qa-evidence/sidebar-empty-state-card/before-light.png",
  "docs/qa.md",
  "docs/refactors/session-decomposition-plan.md",
  "docs/relay-endpoint-security.md",
  "docs/release.md",
  "docs/rpc-namespacing.md",
  "docs/service-proxy.md",
  "docs/terminal-worker.md",
  "docs/website-i18n.md",
  "packages/app/src/dictation/dictation-stream-sender.test.ts",
  "packages/app/src/dictation/dictation-stream-sender.ts",
  "packages/app/src/hooks/use-dictation-audio-source.d.ts",
  "packages/app/src/hooks/use-dictation-audio-source.native.ts",
  "packages/app/src/hooks/use-dictation-audio-source.types.ts",
  "packages/app/src/hooks/use-dictation-audio-source.web.ts",
  "packages/app/src/hooks/use-is-dictation-ready.ts",
  "packages/app/src/screens/settings/voice/speech-provider-form.test.ts",
  "packages/app/src/screens/settings/voice/speech-provider-form.ts",
  "packages/app/src/screens/settings/voice/speech-provider-sheet.tsx",
  "packages/app/src/screens/settings/voice/use-local-speech-models.ts",
  "packages/app/src/screens/settings/voice/voice-settings.test.ts",
  "packages/app/src/screens/settings/voice/voice-settings.ts",
]);

function parseArgs(argv) {
  const args = { base: "HEAD", check: false };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--base" && value) {
      args.base = value;
      i += 1;
    } else if (key === "--upstream" && value) {
      args.upstream = value;
      i += 1;
    } else if (key === "--check") {
      args.check = true;
    } else if (key === "--check-hunks") {
      if (!value || value.startsWith("-")) {
        throw new Error("--check-hunks 缺少 <ref> 参数");
      }
      args.checkHunks = value;
      i += 1;
    } else {
      throw new Error(`未知参数：${key}（支持 --base / --upstream / --check / --check-hunks）`);
    }
  }
  if (args.checkHunks !== undefined && !args.check) {
    throw new Error("--check-hunks 只能与 --check 一起使用");
  }
  return args;
}

function git(...cmdArgs) {
  return execFileSync("git", cmdArgs, {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function gitOrNull(...cmdArgs) {
  try {
    return git(...cmdArgs);
  } catch {
    return null;
  }
}

function revParse(ref) {
  const out = gitOrNull("rev-parse", "--verify", `${ref}^{commit}`);
  if (out === null) {
    throw new Error(`找不到 ref：${ref}（先 git fetch 相关远端）`);
  }
  return out.trim();
}

function isAncestor(ancestor, descendant) {
  return gitOrNull("merge-base", "--is-ancestor", ancestor, descendant) !== null;
}

function resolveCheckUpstream(baseSha, upstream) {
  if (!isAncestor(CHECK_SYNC_POINT, baseSha)) {
    throw new Error(
      `--check 的目标提交必须包含上游同步点 ${CHECK_SYNC_POINT}。` +
        "浅克隆请在 worktree 所属仓库运行 git fetch --unshallow origin 后重试。" +
        "其他检出请更新 origin/main，并检查目标分支是否包含该同步点。",
    );
  }
  if (upstream === undefined) return CHECK_SYNC_POINT;
  const upstreamSha = revParse(upstream);
  return isAncestor(CHECK_SYNC_POINT, upstreamSha) ? upstreamSha : CHECK_SYNC_POINT;
}

function subject(ref) {
  return git("log", "-1", "--date=iso-strict", "--format=%h %ad %s", ref).trim();
}

function changedFiles(from, to) {
  return git("diff", "--name-only", `${from}`, `${to}`)
    .split("\n")
    .filter((line) => line.length > 0);
}

function isThorPath(file) {
  return THOR_DIRS.some((dir) => file.startsWith(dir));
}

function countMarkers(ref, file) {
  const content = gitOrNull("show", `${ref}:${file}`);
  if (content === null) return null;
  return content.split("\n").filter((line) => MARKER.test(line)).length;
}

function upstreamModifiedByThor(base, thor) {
  // 只算“上游本来就有、Thor 又改了”的文件；Thor 新建的文件无法和上游冲突。
  return changedFiles(base, thor).filter(
    (file) => !isThorPath(file) && gitOrNull("cat-file", "-e", `${base}:${file}`) !== null,
  );
}

function isHunkCheckExcluded(file) {
  return (
    file.endsWith(".md") ||
    file.endsWith(".json") ||
    file.startsWith("packages/app/src/i18n/resources/")
  );
}

function diffHunks(from, to, file) {
  const diff = git("diff", "--no-color", "--no-ext-diff", "-U0", from, to, "--", file);
  const hunks = [];
  for (const line of diff.split("\n")) {
    const match = DIFF_HUNK_HEADER.exec(line);
    if (!match) continue;
    const start = Number(match[1]);
    const count = match[2] === undefined ? 1 : Number(match[2]);
    if (count === 0) continue;
    hunks.push({ start, end: start + count - 1 });
  }
  return hunks;
}

function hunksOverlap(a, b) {
  return a.start <= b.end && b.start <= a.end;
}

function isImportSpecifierList(text) {
  const parts = text.split(",");
  if (parts.at(-1).trim() === "") parts.pop();
  return parts.length > 0 && parts.every((part) => IMPORT_SPECIFIER.test(part.trim()));
}

function isMultilineImportStart(line) {
  const match = MULTILINE_IMPORT_START.exec(line);
  if (!match) return false;
  const trailing = match[1].trim();
  return trailing === "" || isImportSpecifierList(trailing);
}

function isMultilineImportEnd(line) {
  const match = MULTILINE_IMPORT_END.exec(line);
  if (!match) return false;
  const leading = match[1].trim();
  return leading === "" || isImportSpecifierList(leading);
}

function isStandaloneImportBlock(nonBlank) {
  let inMultiline = false;
  for (const line of nonBlank) {
    if (!inMultiline) {
      if (SINGLE_LINE_IMPORT.test(line)) continue;
      if (isMultilineImportStart(line)) {
        inMultiline = true;
        continue;
      }
      return false;
    }
    if (isMultilineImportEnd(line)) {
      inMultiline = false;
      continue;
    }
    if (!isImportSpecifierList(line)) return false;
  }
  return !inMultiline;
}

function isInsideMultilineImport(fileLines, start, end, nonBlank) {
  if (!nonBlank.every(isImportSpecifierList)) return false;

  let before = start - 2;
  while (before >= 0) {
    const trimmed = fileLines[before].trim();
    if (trimmed === "" || isImportSpecifierList(trimmed)) {
      before -= 1;
      continue;
    }
    if (!isMultilineImportStart(trimmed)) return false;
    break;
  }
  if (before < 0) return false;

  let after = end;
  while (after < fileLines.length) {
    const trimmed = fileLines[after].trim();
    if (trimmed === "" || isImportSpecifierList(trimmed)) {
      after += 1;
      continue;
    }
    return isMultilineImportEnd(trimmed);
  }
  return false;
}

// Allow pure import additions (including specifiers added inside an existing multi-line import)
// so a top-of-file import paired with a marked logic hunk does not false-positive.
function isPureImportHunk(fileLines, start, end) {
  const nonBlank = fileLines
    .slice(start - 1, end)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (nonBlank.length === 0) return false;
  return (
    isStandaloneImportBlock(nonBlank) || isInsideMultilineImport(fileLines, start, end, nonBlank)
  );
}

function findUnmarkedHunks({ fork, sinceSha, baseSha, thorFiles }) {
  const thorFileSet = new Set(thorFiles);
  const candidates = changedFiles(sinceSha, baseSha)
    .filter(
      (file) =>
        thorFileSet.has(file) && !UNMARKED_ALLOWLIST.has(file) && !isHunkCheckExcluded(file),
    )
    .sort((a, b) => a.localeCompare(b));

  const violations = [];
  for (const file of candidates) {
    const content = gitOrNull("show", `${baseSha}:${file}`);
    if (content === null) continue;

    const commitHunks = diffHunks(sinceSha, baseSha, file);
    if (commitHunks.length === 0) continue;

    const forkHunks = diffHunks(fork, baseSha, file);
    const fileLines = content.split("\n");
    for (const fh of forkHunks) {
      if (!commitHunks.some((ch) => hunksOverlap(fh, ch))) continue;
      const windowStart = Math.max(1, fh.start - 2);
      const hasMarker = fileLines.slice(windowStart - 1, fh.end).some((line) => MARKER.test(line));
      if (hasMarker || isPureImportHunk(fileLines, fh.start, fh.end)) continue;
      violations.push({ file, start: fh.start, end: fh.end });
    }
  }
  return violations;
}

function formatHunkViolation({ file, start, end }) {
  if (start === end) return `${file}:${start}`;
  return `${file}:${start}-${end}`;
}

function checkUnmarked(unmarked, unmarkedHunks = []) {
  const modified = new Set(unmarked.filter(({ deleted }) => !deleted).map(({ file }) => file));
  const deleted = new Set(unmarked.filter((entry) => entry.deleted).map(({ file }) => file));
  const missingMarkers = modified.difference(UNMARKED_ALLOWLIST);
  const unexpectedDeletions = deleted.difference(DELETED_ALLOWLIST);
  const stale = [
    ...UNMARKED_ALLOWLIST.difference(modified),
    ...DELETED_ALLOWLIST.difference(deleted),
  ];

  if (
    missingMarkers.size === 0 &&
    unexpectedDeletions.size === 0 &&
    stale.length === 0 &&
    unmarkedHunks.length === 0
  ) {
    console.log(
      `upstream-report --check 通过：${modified.size} 个无标记改动，${deleted.size} 个上游文件删除均已列入欠账清单。`,
    );
    return;
  }

  console.error("upstream-report --check 失败。");
  if (missingMarkers.size > 0) {
    console.error("请在以下文件的改动处添加 THOR(<主题>): <为什么>，见 UPSTREAM-PORT.md §8：");
    for (const file of missingMarkers) console.error(`- ${file}`);
  }
  if (unexpectedDeletions.size > 0) {
    console.error(
      "以下上游文件已删除，请恢复文件，或在 PR 中说明删除原因并经审查后将路径列入 DELETED_ALLOWLIST：",
    );
    for (const file of unexpectedDeletions) console.error(`- ${file}`);
  }
  if (stale.length > 0) {
    console.error("以下欠账已过期，请从对应的允许清单移出：");
    for (const file of stale) console.error(`- ${file}`);
  }
  if (unmarkedHunks.length > 0) {
    console.error(
      "请在以下新增或修改的代码块添加 THOR(<主题>): <为什么>，见 UPSTREAM-PORT.md §8：",
    );
    for (const violation of unmarkedHunks) {
      console.error(`- ${formatHunkViolation(violation)}`);
    }
  }
  process.exitCode = 1;
}

function main() {
  const { base, upstream, check, checkHunks } = parseArgs(process.argv.slice(2));
  const baseSha = revParse(base);
  const upstreamRef = upstream ?? (check ? CHECK_SYNC_POINT : "upstream/main");
  const upstreamSha = check ? resolveCheckUpstream(baseSha, upstream) : revParse(upstreamRef);
  const fork = git("merge-base", baseSha, upstreamSha).trim();

  const thorFiles = upstreamModifiedByThor(fork, baseSha);

  const marked = [];
  const unmarked = [];
  for (const file of thorFiles) {
    const markers = countMarkers(baseSha, file);
    if (markers > 0) marked.push({ file, markers });
    else unmarked.push({ file, deleted: markers === null });
  }
  unmarked.sort((a, b) => a.file.localeCompare(b.file));
  if (check) {
    let unmarkedHunks = [];
    if (checkHunks !== undefined) {
      unmarkedHunks = findUnmarkedHunks({
        fork,
        sinceSha: revParse(checkHunks),
        baseSha,
        thorFiles,
      });
    }
    checkUnmarked(unmarked, unmarkedHunks);
    return;
  }

  const upstreamOnly = changedFiles(fork, upstreamSha).filter((f) => !isThorPath(f));
  const upstreamCommitCount = Number(git("rev-list", "--count", `${fork}..${upstreamSha}`).trim());
  const thorCommitCount = Number(git("rev-list", "--count", `${fork}..${baseSha}`).trim());

  const thorFileSet = new Set(thorFiles);
  const bothSides = upstreamOnly.filter((file) => thorFileSet.has(file)).sort();

  marked.sort((a, b) => b.markers - a.markers || a.file.localeCompare(b.file));

  const lines = [];
  lines.push(`# 上游同步盘点（${base} vs ${upstreamRef}）`, "");
  lines.push(`分叉点：${subject(fork)}`);
  lines.push(`上游 HEAD：${subject(upstreamSha)}`);
  lines.push(`Thor HEAD：${subject(baseSha)}`);
  lines.push("");
  lines.push(`上游新增提交：${upstreamCommitCount}`);
  lines.push(`Thor 独有提交：${thorCommitCount}`);
  lines.push(`上游改动文件：${upstreamOnly.length}`);
  lines.push(
    `Thor 改过的上游文件：${thorFiles.length}（带标记 ${marked.length}，无标记 ${unmarked.length}）`,
  );
  lines.push(`两边都改过（冲突候选）：${bothSides.length}`);
  lines.push("");

  lines.push(`## 两边都改过的文件（${bothSides.length}）`, "");
  if (bothSides.length === 0) lines.push("无。");
  for (const file of bothSides) lines.push(`- ${file}`);
  lines.push("");

  lines.push(`## Thor 改过的上游文件，THOR 标记数（${marked.length}）`, "");
  if (marked.length === 0) lines.push("无。");
  for (const { file, markers } of marked) lines.push(`- ${markers}\t${file}`);
  lines.push("");

  lines.push(`## 没带 THOR 标记的上游改动（${unmarked.length}，应为 0）`, "");
  if (unmarked.length === 0) lines.push("无。");
  for (const { file } of unmarked) lines.push(`- ${file}`);
  lines.push("");

  process.stdout.write(`${lines.join("\n")}\n`);
}

main();
