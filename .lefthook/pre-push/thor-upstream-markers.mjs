import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

// Git writes one row per ref update. Validate each branch tip being pushed.
for (const update of readFileSync(0, "utf8").trimEnd().split("\n")) {
  const [localRef, localSha, remoteRef] = update.split(" ");
  if (localRef === "(delete)" || !remoteRef?.startsWith("refs/heads/")) continue;

  const { error, status } = spawnSync(
    process.execPath,
    ["scripts/thor/upstream-report.mjs", "--check", "--base", localSha],
    { stdio: "inherit" },
  );
  if (error) throw error;
  if (status !== 0) process.exit(status ?? 1);
}
