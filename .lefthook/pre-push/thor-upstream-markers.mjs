import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const reportPath = "scripts/thor/upstream-report.mjs";
const checked = new Set();

// THOR(P2-50): validate each pushed commit with the checker and allowances it ships.
for (const update of readFileSync(0, "utf8").trimEnd().split("\n")) {
  const [localRef, localSha, remoteRef] = update.split(" ");
  if (localRef === "(delete)" || !remoteRef?.startsWith("refs/heads/")) continue;
  if (checked.has(localSha)) continue;
  checked.add(localSha);

  const hasReport = execFileSync("git", ["ls-tree", "--name-only", localSha, "--", reportPath], {
    encoding: "utf8",
  });
  const input = hasReport ? execFileSync("git", ["show", `${localSha}:${reportPath}`]) : undefined;
  const script = hasReport ? ["--input-type=module", "-"] : [reportPath];
  const { error, status, stdout } = spawnSync(
    process.execPath,
    [...script, "--check", "--base", localSha],
    { input, encoding: "utf8", stdio: ["pipe", "pipe", "inherit"] },
  );
  if (error) throw error;
  if (status !== 0) {
    process.stdout.write(stdout);
    process.exitCode = status ?? 1;
    break;
  }
  // Older checker versions print the full report before their success summary.
  if (stdout) console.log(stdout.trimEnd().split("\n").at(-1));
}
