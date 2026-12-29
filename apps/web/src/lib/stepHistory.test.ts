import { describe, expect, it } from "vitest";
import { buildBars, mergeDays, periodRange, summarize, syncStatus, weekStart } from "./stepHistory";

const today = "2026-12-29"; // a Tuesday
const day = (steps: number) => ({ steps, calories: 0, distanceMeters: 0 });

describe("periods", () => {
  it("weeks run Monday to Sunday", () => {
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(periodRange("W", 0, today)).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(periodRange("W", 1, today)).toEqual({ start: "2026-12-21", end: "2026-12-27" });
  });

  it("months and longer views use whole months, across years and February", () => {
    expect(periodRange("M", 10, today)).toEqual({ start: "2026-02-01", end: "2026-02-28" });
    expect(periodRange("6M", 0, today)).toEqual({ start: "2026-07-01", end: "2026-12-31" });
    expect(periodRange("6M", 1, today)).toEqual({ start: "2026-01-01", end: "2026-06-30" });
    expect(periodRange("Y", 0, "2027-02-10")).toEqual({ start: "2026-03-01", end: "2027-02-28" });
  });
});

describe("bars", () => {
  const days = mergeDays([], { "2026-12-01": day(4000), "2026-12-03": day(8000), "2026-11-30": day(100) });

  it("leaves days without data empty instead of showing 0", () => {
    const bars = buildBars("M", "2026-12-01", "2026-12-31", days);
    expect(bars).toHaveLength(31);
    expect(bars.slice(0, 3).map((b) => b.value)).toEqual([4000, null, 8000]);
  });

  it("averages longer views per day with data and covers every day once", () => {
    const year = buildBars("Y", "2026-01-01", "2026-12-31", days);
    expect(year).toHaveLength(12);
    expect(year[11]?.value).toBe(6000);
    const weeks = buildBars("6M", "2026-07-01", "2026-12-31", days);
    expect(weeks[0]?.start).toBe("2026-07-01");
    expect(weeks.at(-1)?.end).toBe("2026-12-31");
    expect(weeks.reduce((n, w) => n + (Date.parse(w.end) - Date.parse(w.start)) / 864e5 + 1, 0)).toBe(184);
  });

  it("summarises only the range", () => {
    const s = summarize(days, "2026-12-01", "2026-12-31");
    expect(s).toMatchObject({ total: 12000, average: 6000, daysWithData: 2, best: { date: "2026-12-03" } });
    expect(summarize(days, "2025-01-01", "2025-01-31").average).toBeNull();
  });
});

describe("calories and distance", () => {
  const days = mergeDays(
    [{ date: "2026-12-28", steps: 9000, calories: 400, distanceMeters: 6500 }],
    {
      "2026-12-28": { steps: 9000, calories: 450, distanceMeters: 6510 },
      "2026-12-27": { steps: 12000, calories: 300, distanceMeters: 9500 },
    }
  );

  it("charts and summarises the chosen metric", () => {
    const values = (metric: "calories" | "distance") =>
      buildBars("W", "2026-12-22", "2026-12-28", days, metric).slice(-2).map((b) => b.value);
    expect(values("calories")).toEqual([300, 400]);
    expect(values("distance")).toEqual([9500, 6500]);
    expect(summarize(days, "2026-12-22", "2026-12-28", "calories")).toMatchObject({
      total: 700,
      average: 350,
      best: { date: "2026-12-28", value: 400 },
    });
    expect(buildBars("Y", "2026-01-01", "2026-12-31", days, "distance")[11]?.value).toBe(8000);
  });

  it("checks sync per metric, ignoring differences too small to show", () => {
    const day = days.get("2026-12-28")!;
    expect(syncStatus("2026-12-28", day, today, "steps")).toBe("synced");
    expect(syncStatus("2026-12-28", day, today, "calories")).toBe("behind");
    expect(syncStatus("2026-12-28", day, today, "distance")).toBe("synced");
  });
});

describe("sync check", () => {
  it("compares Fit & Lit's record with Google Health", () => {
    const days = mergeDays(
      [{ date: "2026-12-28", ...day(12000) }, { date: "2026-12-27", ...day(9000) }],
      { "2026-12-28": day(12265), "2026-12-27": day(9000), "2026-12-26": day(5000), "2026-10-01": day(7000) }
    );
    const status = (d: string) => syncStatus(d, days.get(d)!, today);
    expect(days.get("2026-12-28")?.steps).toBe(12000);
    expect(status("2026-12-28")).toBe("behind");
    expect(status("2026-12-27")).toBe("synced");
    expect(status("2026-12-26")).toBe("missing");
    expect(status("2026-10-01")).toBe("history");
  });
});
