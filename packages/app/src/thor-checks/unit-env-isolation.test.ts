import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  UNIT_TEST_DEFAULT_LOCALE,
  UNIT_TEST_DEFAULT_TIMEZONE,
} from "../../test-stubs/unit-env-isolation";

const appDir = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../..");
const require = createRequire(import.meta.url);
const vitestEntry = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");

describe("unit test environment isolation", () => {
  it("pins default locale to en-US and timezone to UTC while preserving explicit locales", () => {
    const resolved = Intl.DateTimeFormat().resolvedOptions();
    expect(resolved.locale).toBe(UNIT_TEST_DEFAULT_LOCALE);
    expect(resolved.timeZone).toBe(UNIT_TEST_DEFAULT_TIMEZONE);
    expect(new Date("2026-01-15T12:00:00.000Z").getTimezoneOffset()).toBe(0);

    const sample = new Date(Date.UTC(2026, 8, 8, 12, 0));
    expect(
      new Intl.DateTimeFormat(undefined, {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(sample),
    ).toBe("September 8, 2026");
    expect(
      new Intl.DateTimeFormat("zh-CN", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      }).format(sample),
    ).toBe("2026年9月8日");
    expect(sample.toLocaleDateString(undefined, { weekday: "long", timeZone: "UTC" })).toBe(
      "Tuesday",
    );
    expect(sample.toLocaleDateString("zh-CN", { weekday: "long", timeZone: "UTC" })).toBe("星期二");
    expect((12345.67).toLocaleString()).toBe("12,345.67");
    expect((12345.67).toLocaleString("fr").replace(/\s/g, " ")).toBe("12 345,67");
  });

  it("defaults EXPO_PUBLIC_THOR_DUAL off for unit workers", () => {
    expect(process.env.EXPO_PUBLIC_THOR_DUAL).toBe("");
  });

  it("preserves Intl prototype constructor identity after wrapping", () => {
    expect(new Intl.DateTimeFormat().constructor).toBe(Intl.DateTimeFormat);
    expect(Intl.DateTimeFormat().constructor).toBe(Intl.DateTimeFormat);
    expect(new Intl.NumberFormat().constructor).toBe(Intl.NumberFormat);
    expect(new Intl.Collator().constructor).toBe(Intl.Collator);
    expect(new Intl.PluralRules().constructor).toBe(Intl.PluralRules);
    expect(new Intl.RelativeTimeFormat().constructor).toBe(Intl.RelativeTimeFormat);
    expect(new Intl.ListFormat().constructor).toBe(Intl.ListFormat);
    expect(new Intl.DisplayNames(undefined, { type: "language" }).constructor).toBe(
      Intl.DisplayNames,
    );
    expect(new Intl.Segmenter().constructor).toBe(Intl.Segmenter);

    const descriptor = Object.getOwnPropertyDescriptor(
      Intl.DateTimeFormat.prototype,
      "constructor",
    );
    expect(descriptor).toMatchObject({
      value: Intl.DateTimeFormat,
      writable: true,
      enumerable: false,
      configurable: true,
    });
  });

  it("keeps date, locale, and single-screen suites passing under hostile outer environment variables", () => {
    const result = spawnSync(
      process.execPath,
      [
        vitestEntry,
        "run",
        "--project",
        "unit",
        "src/utils/time.test.ts",
        "src/changelog/internal/parse-changelog.test.ts",
        "src/usage/format.test.ts",
        "src/dual-overlays-stick.test.tsx",
        "src/dual-top-clean.test.ts",
      ],
      {
        cwd: appDir,
        env: {
          ...process.env,
          LC_ALL: "zh_CN.UTF-8",
          LANG: "zh_CN.UTF-8",
          TZ: "America/Los_Angeles",
          EXPO_PUBLIC_THOR_DUAL: "1",
        },
        encoding: "utf8",
        timeout: 45_000,
      },
    );

    expect(result.error).toBeUndefined();
    expect(result.status, result.stdout + result.stderr).toBe(0);
  }, 50_000);
});
