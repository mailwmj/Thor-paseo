import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const oxlintBin = path.join(repoRoot, "node_modules/.bin/oxlint");
const pluginPath = path.join(repoRoot, "scripts/oxlint/paseo-plugin.mjs");

function lint(source, rule = "paseo/no-raw-pressable", options, filename = "probe.tsx") {
  const config = JSON.stringify({
    jsPlugins: [pluginPath],
    rules: { [rule]: options ? ["error", options] : "error" },
  });
  return lintWithConfig(source, config, filename);
}

function lintWithConfig(source, config, filename) {
  const dir = mkdtempSync(path.join(tmpdir(), "paseo-oxlint-"));
  try {
    writeFileSync(path.join(dir, ".oxlintrc.json"), config);
    mkdirSync(path.dirname(path.join(dir, filename)), { recursive: true });
    writeFileSync(path.join(dir, filename), source);
    const result = spawnSync(oxlintBin, ["-c", ".oxlintrc.json", filename], {
      cwd: dir,
      encoding: "utf8",
    });
    return { failed: result.status !== 0, output: result.stdout + result.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a raw Pressable from react-native is reported", () => {
  const result = lint(
    'import { Pressable, View } from "react-native";\nexport { Pressable, View };\n',
  );
  assert.equal(result.failed, true);
  assert.match(result.output, /no-raw-pressable/);
});

test("an aliased gesture-handler touchable is reported", () => {
  const result = lint(
    'import { TouchableOpacity as Tap } from "react-native-gesture-handler";\nexport { Tap };\n',
  );
  assert.equal(result.failed, true);
  assert.match(result.output, /no-raw-pressable/);
});

test("press primitives and pressable types are allowed", () => {
  const result = lint(
    'import { View, type PressableProps } from "react-native";\n' +
      'import { ToolbarButton } from "@/components/ui/pane-content-toolbar";\n' +
      "export type Props = PressableProps;\nexport { View, ToolbarButton };\n",
  );
  assert.equal(result.failed, false, result.output);
});

// THOR(P2-49): exercise the repository override with real Oxlint binding resolution.
test("the app config rejects unistyles StyleSheet spreads", () => {
  const config = readFileSync(path.join(repoRoot, ".oxlintrc.json"), "utf8").replace(
    '"./scripts/oxlint/paseo-plugin.mjs"',
    JSON.stringify(pluginPath),
  );
  const result = lintWithConfig(
    'import { StyleSheet } from "react-native-unistyles";\n' +
      "export const probe = { ...StyleSheet.absoluteFillObject };\n",
    config,
    "packages/app/src/p2-49-probe.ts",
  );
  assert.equal(result.failed, true, result.output);
  assert.match(result.output, /paseo\(no-unistyles-style-spread\)/);
});

const unistylesRule = "paseo/no-unistyles-style-spread";
const unistylesDiagnostic = /Nitro StyleSheet constants are undefined at runtime/;

for (const source of [
  'import { StyleSheet as Styles } from "react-native-unistyles"; export const style = { ...Styles["absoluteFill"] };',
  'import * as Uni from "react-native-unistyles"; export const style = { ...Uni.StyleSheet.absoluteFill };',
]) {
  test(`unistyles spread is reported: ${source}`, () => {
    const result = lint(source, unistylesRule);
    assert.equal(result.failed, true, result.output);
    assert.match(result.output, unistylesDiagnostic);
  });
}

const unistylesImport = 'import { StyleSheet } from "react-native-unistyles";';
const unistylesNamespace = 'import * as Uni from "react-native-unistyles";';

for (const [name, setup, value] of [
  ["StyleSheet alias", `${unistylesImport} const S = StyleSheet;`, "S.absoluteFill"],
  [
    "destructured member",
    `${unistylesImport} const { absoluteFill } = StyleSheet;`,
    "absoluteFill",
  ],
  // THOR(P2-50): defaulted destructuring can still produce a unistyles binding.
  [
    "destructured member with default",
    `${unistylesImport} const { absoluteFill = {} } = StyleSheet;`,
    "absoluteFill",
  ],
  [
    "namespace StyleSheet destructuring with default",
    `${unistylesNamespace} const { StyleSheet: S = {} } = Uni;`,
    "S.absoluteFill",
  ],
  // THOR(P2-50): follow unistyles values supplied by destructuring defaults.
  [
    "unistyles member as object default",
    `${unistylesImport} const opts = {}; const { fill = StyleSheet.absoluteFill } = opts;`,
    "fill",
  ],
  [
    "unistyles StyleSheet as object default",
    `${unistylesImport} const opts = {}; const { S = StyleSheet } = opts;`,
    "S.absoluteFill",
  ],
  [
    "unistyles member as array default",
    `${unistylesImport} const arr = []; const [fill = StyleSheet.absoluteFill] = arr;`,
    "fill",
  ],
  [
    "unistyles member as namespace destructuring default",
    `${unistylesNamespace} const { x = Uni.StyleSheet.absoluteFill } = Uni;`,
    "x",
  ],
  [
    "unistyles default alias in the same pattern",
    `${unistylesImport} const { first = StyleSheet.absoluteFill, fill = first } = {};`,
    "fill",
  ],
  ["member alias", `${unistylesImport} const fill = StyleSheet.absoluteFill;`, "fill"],
  ["namespace alias", `${unistylesNamespace} const U = Uni;`, "U.StyleSheet.absoluteFill"],
  [
    "namespace StyleSheet alias",
    `${unistylesNamespace} const S = Uni.StyleSheet;`,
    "S.absoluteFill",
  ],
  [
    "namespace StyleSheet destructuring",
    `${unistylesNamespace} const { StyleSheet: S } = Uni;`,
    "S.absoluteFill",
  ],
  [
    "namespace nested destructuring",
    `${unistylesNamespace} const { StyleSheet: { absoluteFill: fill } } = Uni;`,
    "fill",
  ],
  [
    "namespace member alias",
    `${unistylesNamespace} const fill = Uni.StyleSheet.absoluteFill;`,
    "fill",
  ],
  ["as assertion", unistylesImport, "(StyleSheet.absoluteFill as object)"],
  ["non-null assertion", unistylesImport, "StyleSheet.absoluteFill!"],
  ["parentheses", unistylesImport, "((StyleSheet.absoluteFill))"],
  ["nullish fallback", unistylesImport, "(StyleSheet.absoluteFill ?? {})"],
  ["logical OR fallback", unistylesImport, "(StyleSheet.absoluteFill || {})"],
  // THOR(P2-50): the logical right operand and both ternary branches can be spread.
  [
    "logical AND",
    `${unistylesImport} declare const on: boolean;`,
    "(on && StyleSheet.absoluteFill)",
  ],
  [
    "ternary consequent",
    `${unistylesImport} declare const on: boolean;`,
    "(on ? StyleSheet.absoluteFill : {})",
  ],
  [
    "ternary alternate",
    `${unistylesImport} declare const on: boolean;`,
    "(on ? {} : StyleSheet.absoluteFill)",
  ],
  [
    "type and value with the same name",
    `type StyleSheet = object; ${unistylesImport}`,
    "StyleSheet.absoluteFill",
  ],
  [
    "require destructuring",
    'const { StyleSheet } = require("react-native-unistyles");',
    "StyleSheet.absoluteFill",
  ],
  // THOR(P2-50): a static template literal works like a string in require.
  [
    "require template literal",
    "const Uni = require(`react-native-unistyles`);",
    "Uni.StyleSheet.absoluteFill",
  ],
  [
    "import equals require",
    'import Uni = require("react-native-unistyles");',
    "Uni.StyleSheet.absoluteFill",
  ],
  [
    "await import",
    'const Uni = await import("react-native-unistyles");',
    "Uni.StyleSheet.absoluteFill",
  ],
  [
    "await import template literal",
    "const Uni = await import(`react-native-unistyles`);",
    "Uni.StyleSheet.absoluteFill",
  ],
  ["template literal key", unistylesNamespace, "Uni[`StyleSheet`][`absoluteFill`]"],
]) {
  test(`unistyles spread rejects ${name}`, () => {
    const result = lint(
      `${setup}\nexport const style = { ...${value} };`,
      unistylesRule,
      undefined,
      "probe.ts",
    );
    assert.equal(result.failed, true, result.output);
    assert.match(result.output, unistylesDiagnostic);
  });
}

test("React Native styles, shadowed bindings and other unistyles exports can be spread", () => {
  const result = lint(
    'import { StyleSheet as NativeStyles } from "react-native";\n' +
      'import { StyleSheet } from "react-native-unistyles";\n' +
      'import * as Uni from "react-native-unistyles";\n' +
      "export const styles = StyleSheet.create({ probe: { ...NativeStyles.absoluteFill } });\n" +
      "const { absoluteFill: fill } = NativeStyles;\n" +
      "export const native = { ...(fill ?? {}) };\n" +
      "export const runtime = { ...Uni.UnistylesRuntime };\n" +
      "export function local(StyleSheet: { absoluteFill: object }) {\n" +
      "  return { ...StyleSheet.absoluteFill };\n" +
      "}\n",
    unistylesRule,
  );
  assert.equal(result.failed, false, result.output);
});

// THOR(P2-50): keep React Native conditional spreads and the existing const-only scope.
test("React Native conditional spreads, predicates and mutable aliases remain allowed", () => {
  const result = lint(
    'import { StyleSheet as NativeStyles } from "react-native";\n' +
      `${unistylesImport}\n` +
      "declare const on: boolean;\n" +
      "const { absoluteFill = {} } = NativeStyles;\n" +
      "const { nativeFill = NativeStyles.absoluteFill } = {};\n" +
      "let S = StyleSheet;\n" +
      "export const native = { ...nativeFill, ...(on ? absoluteFill : {}), ...(on && NativeStyles.absoluteFill) };\n" +
      "export const predicates = { ...(StyleSheet.absoluteFill && {}), ...(StyleSheet.absoluteFill ? {} : {}) };\n" +
      "export const mutable = { ...S.absoluteFill };\n",
    unistylesRule,
  );
  assert.equal(result.failed, false, result.output);
});

// THOR(P2-52): catch unistyles StyleSheet defaults in function parameters when spread.
for (const [name, source] of [
  [
    "arrow parameter destructured default",
    `${unistylesImport}\nexport const C = ({ style = StyleSheet.absoluteFill }: { style?: object }) => ({ ...style });`,
  ],
  [
    "function declaration parameter destructured default",
    'import { StyleSheet as styles } from "react-native-unistyles";\n' +
      "export function C({ style = styles.box }: { style?: object }) { return { ...style }; }",
  ],
  [
    "function expression parameter destructured default array spread",
    `${unistylesImport}\nexport const C = function ({ style = StyleSheet.absoluteFill }: { style?: unknown[] }) { return [...style]; };`,
  ],
  [
    "nested parameter destructured default",
    `${unistylesImport}\nexport const C = ({ a: { s = StyleSheet.absoluteFill } }: { a: { s?: object } }) => ({ ...s });`,
  ],
  [
    "direct parameter default",
    `${unistylesImport}\nexport const C = (s: object = StyleSheet.absoluteFill) => ({ ...s });`,
  ],
  [
    "parameter destructured default with outer empty default",
    `${unistylesImport}\nexport const C = ({ style = StyleSheet.absoluteFill }: { style?: object } = {}) => ({ ...style });`,
  ],
  [
    "array parameter destructured default",
    `${unistylesImport}\nexport const C = ([style = StyleSheet.absoluteFill]: [object?]) => ({ ...style });`,
  ],
  [
    "parameter default referencing StyleSheet directly",
    `${unistylesImport}\nexport const C = ({ S = StyleSheet }: { S?: typeof StyleSheet } = {}) => ({ ...S.absoluteFill });`,
  ],
  [
    "function declaration parameter default ignores body shadowing",
    `${unistylesImport}\n` +
      "export function C({ style = StyleSheet.absoluteFill } = {}) {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return { ...style };\n" +
      "}",
  ],
  [
    "arrow parameter default ignores body shadowing",
    `${unistylesImport}\n` +
      "export const C = ({ style = StyleSheet.absoluteFill } = {}) => {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return { ...style };\n" +
      "};",
  ],
  [
    "function expression parameter default ignores body shadowing",
    `${unistylesImport}\n` +
      "export const C = function ({ style = StyleSheet.absoluteFill } = {}) {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return { ...style };\n" +
      "};",
  ],
  [
    "direct parameter default ignores body shadowing",
    `${unistylesImport}\n` +
      "export const C = (s = StyleSheet.absoluteFill) => {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return { ...s };\n" +
      "};",
  ],
  [
    "chained parameter default ignores body shadowing",
    `${unistylesImport}\n` +
      "export const C = (first = StyleSheet.absoluteFill, second = first) => {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return { ...second };\n" +
      "};",
  ],
]) {
  test(`unistyles spread rejects ${name}`, () => {
    const result = lint(source, unistylesRule, undefined, "probe.ts");
    assert.equal(result.failed, true, result.output);
    assert.match(result.output, unistylesDiagnostic);
  });
}

for (const [name, source] of [
  [
    "parameter default plain object is allowed",
    `${unistylesImport}\n` +
      "export const A = ({ style = {} }: { style?: object } = {}) => ({ ...style });\n" +
      "export function B(style: object = {}) { return { ...style }; }\n",
  ],
  [
    "parameter default from non-unistyles member is allowed",
    'import { StyleSheet as NativeStyles } from "react-native";\n' +
      `${unistylesImport}\n` +
      "export const A = (props: { x: object }, { style = props.x }: { style?: object } = {}) => ({ ...style });\n" +
      "export function B({ style = NativeStyles.absoluteFill }: { style?: object } = {}) { return { ...style }; }\n",
  ],
  [
    "parameter unistyles default passed without spreading is allowed",
    `${unistylesImport}\n` +
      "export const A = ({ style = StyleSheet.absoluteFill }: { style?: object } = {}) => [style];\n" +
      "export function B(style: object = StyleSheet.absoluteFill) { return { style }; }\n",
  ],
  [
    "shadowed parameter default hides outer unistyles binding",
    `${unistylesImport}\n` +
      "const style = StyleSheet.absoluteFill;\n" +
      "export function C({ style = {} }: { style?: object } = {}) { return { ...style }; }\n",
  ],
  [
    "parameter default is not shadowed by function body binding",
    `${unistylesImport}\n` +
      "const props = { x: {} };\n" +
      "export function C({ style = props.x } = {}) {\n" +
      "  const props = StyleSheet;\n" +
      "  return { ...style };\n" +
      "}\n",
  ],
  [
    "nested function parameter default sees outer body shadowing",
    `${unistylesImport}\n` +
      "export function outer() {\n" +
      "  const StyleSheet = { absoluteFill: {} };\n" +
      "  return function inner({ style = StyleSheet.absoluteFill } = {}) {\n" +
      "    return { ...style };\n" +
      "  };\n" +
      "}\n",
  ],
]) {
  test(`unistyles spread allows: ${name}`, () => {
    const result = lint(source, unistylesRule, undefined, "probe.ts");
    assert.equal(result.failed, false, result.output);
  });
}

// THOR(P2-52): memoizing unistylesValue keeps repeated default lookups consistent and cycle-safe.
test("memoized default lookups stay consistent across repeated references and deep chains", () => {
  const filename = "packages/app/src/probe.ts";
  const sharedDefault =
    `${unistylesImport}\n` +
    "export function C({ first = StyleSheet.absoluteFill, second = first, third = first }: Record<string, object> = {}) {\n" +
    "  return [\n" +
    "    { ...first },\n" +
    "    { ...second },\n" +
    "    { ...third },\n" +
    "  ];\n" +
    "}\n";
  const allAllowed = lint(
    sharedDefault,
    unistylesRule,
    { allow: { "src/probe.ts": ["absoluteFill", "absoluteFill", "absoluteFill"] } },
    filename,
  );
  assert.equal(allAllowed.failed, false, allAllowed.output);

  const thirdReported = lint(
    sharedDefault,
    unistylesRule,
    { allow: { "src/probe.ts": ["absoluteFill", "absoluteFill"] } },
    filename,
  );
  assert.equal(thirdReported.failed, true, thirdReported.output);
  assert.match(thirdReported.output, unistylesDiagnostic);
  assert.match(thirdReported.output, /packages\/app\/src\/probe\.ts:6:7\]/);
  assert.match(thirdReported.output, /Found 0 warnings and 1 error\./);

  const chainProps = ["a0 = StyleSheet.absoluteFill"];
  for (let i = 1; i <= 24; i += 1) chainProps.push(`a${i} = a${i - 1}`);
  const deepChain = lint(
    `${unistylesImport}\nexport const C = ({ ${chainProps.join(", ")} }: Record<string, object> = {}) => ({ ...a24 });\n`,
    unistylesRule,
    undefined,
    "probe.ts",
  );
  assert.equal(deepChain.failed, true, deepChain.output);
  assert.match(deepChain.output, unistylesDiagnostic);

  const repeatedSafeDefault = lint(
    `${unistylesImport}\nexport const C = ({ a = {}, b = a, c = b }: Record<string, object> = {}) => [{ ...a }, { ...b }, { ...c }];\n`,
    unistylesRule,
    undefined,
    "probe.ts",
  );
  assert.equal(repeatedSafeDefault.failed, false, repeatedSafeDefault.output);
});

test("cyclic defaults terminate and do not poison memoized unistyles lookups", () => {
  const selfCycle = lint(
    `${unistylesImport}\nexport const C = ({ a = a }: Record<string, object> = {}) => ({ ...a });\n`,
    unistylesRule,
    undefined,
    "probe.ts",
  );
  assert.equal(selfCycle.failed, false, selfCycle.output);

  const mutualCycleWithFallback = lint(
    `${unistylesImport}\n` +
      "const { a = b || StyleSheet.absoluteFill, b = a } = {};\n" +
      "export const first = { ...a };\n" +
      "export const second = { ...b };\n",
    unistylesRule,
    undefined,
    "probe.ts",
  );
  assert.equal(mutualCycleWithFallback.failed, true, mutualCycleWithFallback.output);
  const matches = mutualCycleWithFallback.output.match(
    /Nitro StyleSheet constants are undefined at runtime/g,
  );
  assert.equal(matches?.length, 2, mutualCycleWithFallback.output);
});

test("each unistyles exception is consumed once and must be removed when unused", () => {
  const filename = "packages/app/src/probe.ts";
  const options = { allow: { "src/probe.ts": ["absoluteFill"] } };
  const source = 'import { StyleSheet } from "react-native-unistyles";\n';
  const spread = "export const style = { ...StyleSheet.absoluteFill };";
  const allowed = lint(source + spread, unistylesRule, options, filename);
  assert.equal(allowed.failed, false, allowed.output);

  const extra = lint(
    source + spread + " export const extra = { ...StyleSheet.absoluteFill };",
    unistylesRule,
    options,
    filename,
  );
  assert.equal(extra.failed, true, extra.output);
  assert.match(extra.output, unistylesDiagnostic);

  const stale = lint("export const style = {};", unistylesRule, options, filename);
  assert.equal(stale.failed, true, stale.output);
  assert.match(stale.output, /Remove the unused unistyles spread exception for absoluteFill/);
});

test("unistyles exceptions must be removed when their app files are deleted", () => {
  const configPath = path.join(repoRoot, ".oxlintrc.json");
  const { config, error } = ts.parseConfigFileTextToJson(
    configPath,
    readFileSync(configPath, "utf8"),
  );
  assert.equal(error, undefined);
  const override = config.overrides.find(({ rules }) => rules[unistylesRule]);
  for (const file of Object.keys(override.rules[unistylesRule][1].allow)) {
    assert.ok(
      existsSync(path.join(repoRoot, "packages/app", file)),
      `Remove the unused unistyles spread exceptions for deleted file ${file} from .oxlintrc.json.`,
    );
  }
});

for (const source of [
  'import { readFileSync as read } from "node:fs"; export { read };',
  'import { execSync } from "child_process"; export { execSync };',
  'import fs from "node:fs"; export const read = fs.readFileSync;',
  'import { default as fs } from "node:fs"; export const read = fs.readFileSync;',
  'import fs = require("node:fs"); export const read = fs.readFileSync;',
  'import * as fs from "fs"; export const read = fs["readFileSync"];',
  'import cp from "node:child_process"; export const run = cp.spawnSync;',
  'const { readFileSync: read } = require("node:fs"); export { read };',
  'const fs = require("fs"); export const read = fs.readFileSync;',
  'export const run = require("node:child_process").execFileSync;',
  'import fs from "node:fs"; const other = fs; export const read = other.statSync;',
  'export { readFileSync as read } from "node:fs";',
  'export const read = (await import("node:fs")).readFileSync;',
]) {
  test(`sync IO is reported: ${source}`, () => {
    const result = lint(source, "paseo/no-sync-io");
    assert.equal(result.failed, true, result.output);
    assert.match(result.output, /Synchronous Node IO/);
  });
}

test("async IO, types, unrelated methods and shadowed namespaces are allowed", () => {
  const result = lint(
    'import fs from "node:fs"; import { readFile } from "node:fs/promises";\n' +
      'import type { readFileSync } from "node:fs";\n' +
      "export const read = readFile; export const asyncRead = fs.promises.readFile;\n" +
      "export function unrelated(fs: { readFileSync(): void }) { fs.readFileSync(); }\n" +
      "export type Reader = typeof readFileSync;\n",
    "paseo/no-sync-io",
  );
  assert.equal(result.failed, false, result.output);
});

test("sync IO exceptions allow only named APIs in the named server module", () => {
  const options = { allow: { "server/startup.ts": ["readFileSync"] } };
  const source = 'import { readFileSync } from "node:fs"; export { readFileSync };';
  const allowed = lint(
    source,
    "paseo/no-sync-io",
    options,
    "packages/server/src/server/startup.ts",
  );
  assert.equal(allowed.failed, false, allowed.output);
  const otherFile = lint(
    source,
    "paseo/no-sync-io",
    options,
    "packages/server/src/server/session.ts",
  );
  assert.equal(otherFile.failed, true, otherFile.output);
  assert.match(otherFile.output, /Synchronous Node IO/);
  const otherApi = lint(
    'import fs from "node:fs"; export const read = fs.statSync;',
    "paseo/no-sync-io",
    options,
    "packages/server/src/server/startup.ts",
  );
  assert.equal(otherApi.failed, true, otherApi.output);
  assert.match(otherApi.output, /Synchronous Node IO/);
});

test("repository config guards request paths while allowing startup APIs and test fixtures", () => {
  const config = readFileSync(path.join(repoRoot, ".oxlintrc.json"), "utf8").replace(
    '"./scripts/oxlint/paseo-plugin.mjs"',
    JSON.stringify(pluginPath),
  );
  const source = 'import { existsSync } from "node:fs"; export const probe = existsSync;';
  const request = lintWithConfig(source, config, "packages/server/src/server/probe.ts");
  assert.equal(request.failed, true, request.output);
  assert.match(request.output, /Synchronous Node IO/);
  for (const filename of [
    "packages/server/src/server/config.ts",
    "packages/server/src/server/probe.test.ts",
    "packages/app/src/probe.ts",
  ]) {
    const result = lintWithConfig(source, config, filename);
    assert.equal(result.failed, false, result.output);
  }
});

test("sync IO exceptions must be removed when a module stops using the API", () => {
  const result = lint(
    'import { readFile } from "node:fs/promises"; export const read = readFile;',
    "paseo/no-sync-io",
    { allow: { "server/startup.ts": ["readFileSync"] } },
    "packages/server/src/server/startup.ts",
  );
  assert.equal(result.failed, true, result.output);
  assert.match(result.output, /Remove the unused sync IO exception for readFileSync/);
});
