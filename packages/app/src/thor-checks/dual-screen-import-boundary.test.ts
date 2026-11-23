import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const SRC_DIR = path.resolve(__dirname, "..");
const DUAL_SCREEN_DIR = path.join(SRC_DIR, "dual-screen");
const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TEST_FILE = /\.(?:test|spec)\.[^.]+$/;

// Each entry allows one reference to that specifier in the named file.
const ALLOWED_IMPORTS: Record<string, string[]> = {
  "app/_layout.tsx": ["@/dual-screen/shared/instances", "@/dual-screen/shared/instances"],
  "components/page-layout/index.tsx": ["@/dual-screen/settings/use-thor-page-scroll"],
  "hooks/use-dictation.ts": ["@/dual-screen/native", "../dual-screen/native"],
  "screens/settings/gamepad/gamepad-page.tsx": [
    "@/dual-screen/focus/thor-focus-target",
    "@/dual-screen/keys/lower-scroll-sink",
    "@/dual-screen/settings/gamepad-focus",
    "@/dual-screen/keys/pad-bindings",
    "@/dual-screen/keys/pad-binding-store",
    "@/dual-screen/keys/thor-key-host",
    "@/dual-screen/shared/pad-key-label",
  ],
  "screens/settings/voice/voice-page.tsx": ["@/dual-screen/native"],
  "screens/workspace/workspace-screen.tsx": [
    "@/dual-screen/shared/visible-workspace",
    "@/dual-screen/shared/visible-workspace",
  ],
};

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return filePath === DUAL_SCREEN_DIR ? [] : sourceFiles(filePath);
    if (!SOURCE_FILE.test(entry.name) || TEST_FILE.test(entry.name)) return [];
    return [filePath];
  });
}

function isThinBridge(relativeFile: string): boolean {
  return /^dual-[^/]+\.(?:ts|tsx)$/.test(relativeFile);
}

function resolvesIntoDualScreen(importer: string, specifier: string): boolean {
  let target: string;
  if (specifier.startsWith("@/")) {
    target = path.resolve(SRC_DIR, specifier.slice(2));
  } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    target = path.resolve(path.dirname(importer), specifier);
  } else {
    return false;
  }
  return target === DUAL_SCREEN_DIR || target.startsWith(`${DUAL_SCREEN_DIR}${path.sep}`);
}

function moduleSpecifier(node: ts.Node): ts.Node | undefined {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isExternalModuleReference(node)) return node.expression;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument))
    return node.argument.literal;
  if (!ts.isCallExpression(node)) return;
  const callee = node.expression;
  if (
    callee.kind === ts.SyntaxKind.ImportKeyword ||
    (ts.isIdentifier(callee) && callee.text === "require")
  ) {
    return node.arguments[0];
  }
}

function importsIn(file: string) {
  const source = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  const references: { specifier: string; line: number }[] = [];
  function visit(node: ts.Node) {
    const specifier = moduleSpecifier(node);
    if (specifier && ts.isStringLiteralLike(specifier)) {
      const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
      references.push({ specifier: specifier.text, line: line + 1 });
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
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
      if (isThinBridge(relativeFile)) continue;
      for (const reference of importsIn(file)) {
        if (!resolvesIntoDualScreen(file, reference.specifier)) continue;
        const key = `${relativeFile}:${reference.specifier}`;
        const allowance = unusedAllowances.get(key) ?? 0;
        if (allowance > 0) {
          if (allowance === 1) unusedAllowances.delete(key);
          else unusedAllowances.set(key, allowance - 1);
          continue;
        }
        findings.push(
          `${relativeFile}:${reference.line} imports ${reference.specifier}; 经由 src/dual-*.ts(x) 薄挂接，见 AGENTS.md 与 UPSTREAM-PORT.md §2。`,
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
