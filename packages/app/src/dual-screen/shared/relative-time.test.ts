import { describe, expect, it } from "vitest";
import { describeThorAge, formatThorTimeAgo } from "./relative-time";

const NOW = new Date("2026-11-10T12:00:00Z");

const zh: Record<string, string> = {
  "console.time.now": "刚刚",
  "console.time.minutesAgo": "{{count}} 分钟前",
  "console.time.hoursAgo": "{{count}} 小时前",
  "console.time.daysAgo": "{{count}} 天前",
};

function t(key: string, options?: Record<string, unknown>): string {
  const text = zh[key] ?? key;
  return options?.count === undefined ? text : text.replace("{{count}}", String(options.count));
}

describe("describeThorAge", () => {
  it("keeps sub-minute ages at 'now' and counts minutes, hours and days after that", () => {
    expect(describeThorAge(new Date("2026-11-10T11:59:30Z"), NOW).age.kind).toBe("now");
    expect(describeThorAge(new Date("2026-11-10T11:45:00Z"), NOW).age).toEqual({
      kind: "elapsed",
      unit: "minute",
      value: 15,
    });
    expect(describeThorAge(new Date("2026-11-10T09:00:00Z"), NOW).age).toEqual({
      kind: "elapsed",
      unit: "hour",
      value: 3,
    });
    expect(describeThorAge(new Date("2026-11-08T12:00:00Z"), NOW).age).toEqual({
      kind: "elapsed",
      unit: "day",
      value: 2,
    });
  });

  it("falls back to a date once the elapsed count stops meaning anything", () => {
    const old = new Date("2026-10-20T12:00:00Z");
    const described = describeThorAge(old, NOW);
    expect(described.age).toEqual({ kind: "absolute", date: old });
    // A date never changes again, so the row must not keep a timer for it.
    expect(described.resolution).toBe("static");
  });
});

describe("formatThorTimeAgo", () => {
  it("words the age in the interface language instead of English", () => {
    expect(formatThorTimeAgo(new Date("2026-11-10T11:45:00Z"), t, "zh-CN", NOW)).toBe("15 分钟前");
    expect(formatThorTimeAgo(new Date("2026-11-10T11:59:30Z"), t, "zh-CN", NOW)).toBe("刚刚");
    expect(formatThorTimeAgo(new Date("2026-11-08T12:00:00Z"), t, "zh-CN", NOW)).toBe("2 天前");
  });
});
