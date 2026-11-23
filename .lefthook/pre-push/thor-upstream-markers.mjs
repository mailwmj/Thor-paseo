import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const reportPath = "scripts/thor/upstream-report.mjs";
const checked = new Set();

function gitOutput(...args) {
  const { error, status, stdout } = spawnSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
  if (error) throw error;
  if (status !== 0) return null;
  return stdout.trim();
}

function resolveSinceSha(localSha, remoteSha) {
  const hasRemoteCommit =
    Boolean(remoteSha) &&
    !/^0+$/.test(remoteSha) &&
    gitOutput("cat-file", "-e", `${remoteSha}^{commit}`) !== null;
  if (hasRemoteCommit) return remoteSha;

  if (gitOutput("rev-parse", "--verify", "origin/main^{commit}") !== null) {
    const mergeBase = gitOutput("merge-base", localSha, "origin/main");
    if (mergeBase && mergeBase !== localSha) return mergeBase;
  }
  return null;
}

// THOR(P2-50): validate each pushed commit with the checker and allowances it ships.
for (const update of readFileSync(0, "utf8").trimEnd().split("\n")) {
  const [localRef, localSha, remoteRef, remoteSha] = update.split(" ");
  if (localRef === "(delete)" || !remoteRef?.startsWith("refs/heads/")) continue;

  const sinceSha = resolveSinceSha(localSha, remoteSha);
  const checkKey = `${localSha}:${sinceSha ?? ""}`;
  if (checked.has(checkKey)) continue;
  checked.add(checkKey);

  const hasReport = execFileSync("git", ["ls-tree", "--name-only", localSha, "--", reportPath], {
    encoding: "utf8",
  });
  const input = hasReport ? execFileSync("git", ["show", `${localSha}:${reportPath}`]) : undefined;
  const script = hasReport ? ["--input-type=module", "-"] : [reportPath];
  const scriptSource = hasReport ? input.toString("utf8") : readFileSync(reportPath, "utf8");
  const args = [...script, "--check", "--base", localSha];
  if (sinceSha && scriptSource.includes("--check-hunks")) {
    args.push("--check-hunks", sinceSha);
  }
  const { error, status, stdout } = spawnSync(process.execPath, args, {
    input,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "inherit"],
  });
  if (error) throw error;
  if (status !== 0) {
    if (stdout) process.stdout.write(stdout);
    process.exitCode = status ?? 1;
    break;
  }
  // Older checker versions print the full report before their success summary.
  if (stdout) console.log(stdout.trimEnd().split("\n").at(-1));
}
