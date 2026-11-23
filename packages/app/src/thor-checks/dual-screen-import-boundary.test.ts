import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_DIR = path.resolve(__dirname, "..");
const DUAL_SCREEN_DIR = path.join(SRC_DIR, "dual-screen");
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx"]);

// Existing direct imports are debt. Keep each allowance tied to its source line so a new import
// in an already-allowlisted file still fails, and remove an entry when its import is removed.
const ALLOWED_IMPORTS: Record<string, string[]> = {
  "app/_layout.tsx": ["@/dual-screen/shared/instances@176", "@/dual-screen/shared/instances@176"],
  "components/page-layout/index.tsx": ["@/dual-screen/settings/use-thor-page-scroll@10"],
  "hooks/use-dictation.ts": ["@/dual-screen/native@18", "../dual-screen/native@22"],
  "screens/settings/gamepad/gamepad-page.tsx": [
    "@/dual-screen/focus/thor-focus-target@15",
    "@/dual-screen/keys/lower-scroll-sink@16",
    "@/dual-screen/settings/gamepad-focus@17",
    "@/dual-screen/keys/pad-bindings@20",
    "@/dual-screen/keys/pad-binding-store@26",
    "@/dual-screen/keys/thor-key-host@27",
    "@/dual-screen/shared/pad-key-label@28",
  ],
  "screens/settings/voice/voice-page.tsx": ["@/dual-screen/native@8"],
  "screens/workspace/workspace-screen.tsx": [
    "@/dual-screen/shared/visible-workspace@1399",
    "@/dual-screen/shared/visible-workspace@1399",
  ],
};

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(filePath);
    if (!SOURCE_EXTENSIONS.has(path.extname(entry.name))) return [];
    if (/\.(?:test|spec)\.[^.]+$/.test(entry.name)) return [];
    return [filePath];
  });
}

function isThinBridge(relativeFile: string): boolean {
  return /^dual-[^/]+\.(?:ts|tsx)$/.test(relativeFile);
}

function resolvesIntoDualScreen(importer: string, specifier: string): boolean {
  if (specifier === "@/dual-screen" || specifier.startsWith("@/dual-screen/")) return true;
  if (!specifier.startsWith(".")) return false;
  const target = path.resolve(path.dirname(importer), specifier);
  return target === DUAL_SCREEN_DIR || target.startsWith(`${DUAL_SCREEN_DIR}${path.sep}`);
}

interface ImportReference {
  specifier: string;
  line: number;
}

function importsIn(source: string): ImportReference[] {
  const references: ImportReference[] = [];
  const patterns = [
    /\b(?:import|export)\s+(?:(?:type)\s+)?(?:[^;]*?\sfrom\s+)?["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      const start = match.index ?? 0;
      references.push({
        specifier: match[1],
        line: source.slice(0, start).split("\n").length,
      });
    }
  }
  return references;
}

describe("Thor import boundary", () => {
  it("routes all non-test upstream imports through a dual-*.ts(x) bridge", () => {
    const findings: string[] = [];
    const unusedAllowances = new Map<string, number>();
    for (const [file, entries] of Object.entries(ALLOWED_IMPORTS)) {
      for (const entry of entries) {
        const key = `${file}:${entry}`;
        unusedAllowances.set(key, (unusedAllowances.get(key) ?? 0) + 1);
      }
    }

    for (const file of sourceFiles(SRC_DIR)) {
      const relativeFile = path.relative(SRC_DIR, file).replaceAll(path.sep, "/");
      if (relativeFile.startsWith("dual-screen/") || isThinBridge(relativeFile)) continue;
      const source = fs.readFileSync(file, "utf8");
      for (const reference of importsIn(source)) {
        if (!resolvesIntoDualScreen(file, reference.specifier)) continue;
        const key = `${relativeFile}:${reference.specifier}@${reference.line}`;
        const allowance = unusedAllowances.get(key) ?? 0;
        if (allowance > 0) {
          if (allowance === 1) unusedAllowances.delete(key);
          else unusedAllowances.set(key, allowance - 1);
          continue;
        }
        findings.push(
          `${relativeFile}:${reference.line} imports ${reference.specifier}; 经由 src/dual-*.ts 薄挂接，见 UPSTREAM-PORT.md §8。`,
        );
      }
    }

    for (const [key, count] of unusedAllowances) {
      findings.push(
        `${key} is stale (${count} allowance${count === 1 ? "" : "s"}); remove it after fixing the import.`,
      );
    }

    expect(findings, "Thor import boundary violations:\n" + findings.join("\n")).toEqual([]);
  });
});
