#!/usr/bin/env node
// 上游同步盘点：跑一次就知道 `origin/thor` 和 `upstream/main` 分叉多远、
// Thor 改过哪些上游文件、哪些改动漏了 THOR 标记。
//
// 用法（仓库任意 worktree 内）：
//   node scripts/thor/upstream-report.mjs                 # 默认 origin/thor vs upstream/main
//   node scripts/thor/upstream-report.mjs --base origin/thor --upstream upstream/main
//
// 前置：`git fetch upstream` + `git fetch origin`。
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

const MARKER = "THOR(";

function parseArgs(argv) {
  const args = { base: "origin/thor", upstream: "upstream/main" };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === "--base" && value) {
      args.base = value;
      i += 1;
    } else if (key === "--upstream" && value) {
      args.upstream = value;
      i += 1;
    } else {
      throw new Error(`未知参数：${key}（支持 --base / --upstream）`);
    }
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
  if (content === null) return 0;
  return content.split("\n").filter((line) => line.includes(MARKER)).length;
}

function upstreamModifiedByThor(base, thor) {
  // 只算“上游本来就有、Thor 又改了”的文件；Thor 新建的文件无法和上游冲突。
  return changedFiles(base, thor).filter(
    (file) => !isThorPath(file) && gitOrNull("cat-file", "-e", `${base}:${file}`) !== null,
  );
}

function main() {
  const { base, upstream } = parseArgs(process.argv.slice(2));
  const baseSha = revParse(base);
  const upstreamSha = revParse(upstream);
  const fork = git("merge-base", baseSha, upstreamSha).trim();

  const upstreamOnly = changedFiles(fork, upstreamSha).filter((f) => !isThorPath(f));
  const upstreamCommitCount = Number(git("rev-list", "--count", `${fork}..${upstreamSha}`).trim());
  const thorCommitCount = Number(git("rev-list", "--count", `${fork}..${baseSha}`).trim());

  const thorFiles = upstreamModifiedByThor(fork, baseSha);
  const thorFileSet = new Set(thorFiles);
  const bothSides = upstreamOnly.filter((file) => thorFileSet.has(file)).sort();

  const marked = [];
  const unmarked = [];
  for (const file of thorFiles) {
    const markers = countMarkers(baseSha, file);
    (markers > 0 ? marked : unmarked).push({ file, markers });
  }
  marked.sort((a, b) => b.markers - a.markers || a.file.localeCompare(b.file));
  unmarked.sort((a, b) => a.file.localeCompare(b.file));

  const lines = [];
  lines.push(`# 上游同步盘点（${base} vs ${upstream}）`, "");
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
