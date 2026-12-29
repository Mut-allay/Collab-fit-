/**
 * Activity history (steps, calories, distance): which days a view covers, and the bars to draw for it.
 * Dates are 'YYYY-MM-DD' strings in the user's own time zone.
 */

const whole = (n: number) => Math.round(n).toLocaleString();

/** What can be charted. `field` is the key in each day's totals. */
export const METRICS = {
  steps: { label: "Steps", field: "steps", unit: "steps", goal: 10_000, format: whole },
  calories: { label: "Calories", field: "calories", unit: "kcal", goal: 600, format: whole },
  distance: {
    label: "Distance",
    field: "distanceMeters",
    unit: "km",
    goal: 8000,
    format: (metres: number) =>
      (metres / 1000).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  },
} as const;
export type Metric = keyof typeof METRICS;
export const METRIC_IDS = Object.keys(METRICS) as Metric[];
export const isMetric = (value: unknown): value is Metric => METRIC_IDS.includes(value as Metric);

export const PERIODS = [
  { id: "D", label: "Day" },
  { id: "W", label: "Week" },
  { id: "M", label: "Month" },
  { id: "6M", label: "6 months" },
  { id: "Y", label: "Year" },
] as const;
export type Period = (typeof PERIODS)[number]["id"];

export type DayTotals = { steps: number; calories: number; distanceMeters: number };

/** One day as Google Health has it (see api/history.js). */
export type HistoryDay = DayTotals & { manualSteps?: number; sources?: string[] };

export type DayEntry = DayTotals & {
  /** The day is in Fit & Lit's own records, so it counts in competitions. */
  counted: boolean;
  /** What Google Health had when history was last read. */
  google?: HistoryDay;
};

export type Bar = {
  key: string;
  start: string;
  end: string;
  /** Short axis label; empty when there is no room for one. */
  label: string;
  name: string;
  /** Total for a day, or the daily average for a week or month. */
  value: number | null;
};

const DAY_MS = 86_400_000;
const toUtc = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`);
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function toYMD(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const addDays = (ymd: string, days: number) => fromUtc(toUtc(ymd) + days * DAY_MS);

/** First day of the month `months` away from the one containing `ymd`. */
export function monthStart(ymd: string, months = 0): string {
  const [y, m] = ymd.split("-").map(Number) as [number, number];
  return fromUtc(Date.UTC(y, m - 1 + months, 1));
}

/** Monday of the week containing `ymd`. */
export function weekStart(ymd: string): string {
  return addDays(ymd, -((new Date(toUtc(ymd)).getUTCDay() + 6) % 7));
}

export function formatDay(ymd: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: "UTC" }).format(toUtc(ymd));
}

/** First and last day shown, `back` screens before the current one. */
export function periodRange(period: Period, back: number, today: string) {
  switch (period) {
    case "D": {
      const day = addDays(today, -back);
      return { start: day, end: day };
    }
    case "W": {
      const start = addDays(weekStart(today), -7 * back);
      return { start, end: addDays(start, 6) };
    }
    case "M":
      return { start: monthStart(today, -back), end: addDays(monthStart(today, 1 - back), -1) };
    case "6M":
      return {
        start: monthStart(today, -5 - 6 * back),
        end: addDays(monthStart(today, 1 - 6 * back), -1),
      };
    case "Y":
      return {
        start: monthStart(today, -11 - 12 * back),
        end: addDays(monthStart(today, 1 - 12 * back), -1),
      };
  }
}

export function periodTitle(period: Period, start: string, end: string): string {
  if (period === "D") return formatDay(start, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  if (period === "M") return formatDay(start, { month: "long", year: "numeric" });
  if (period === "W") {
    const short = { day: "numeric", month: "short" } as const;
    return `${formatDay(start, short)} – ${formatDay(end, { ...short, year: "numeric" })}`;
  }
  const month = { month: "short", year: "numeric" } as const;
  return `${formatDay(start, month)} – ${formatDay(end, month)}`;
}

/**
 * One entry per day. Fit & Lit's own record wins, because it is what counts in
 * competitions; days it doesn't have come from Google Health's history.
 */
export function mergeDays(
  logs: { date: string; steps: number; calories: number; distanceMeters?: number }[],
  history: Record<string, HistoryDay> = {}
): Map<string, DayEntry> {
  const days = new Map<string, DayEntry>();
  for (const [date, google] of Object.entries(history)) {
    const { steps, calories, distanceMeters } = google;
    days.set(date, { steps, calories, distanceMeters, counted: false, google });
  }
  for (const log of logs) {
    days.set(log.date, {
      steps: log.steps,
      calories: log.calories,
      distanceMeters: log.distanceMeters ?? 0,
      counted: true,
      google: history[log.date],
    });
  }
  return days;
}

/** One metric over the days in range that have data. */
export function summarize(
  days: Map<string, DayEntry>,
  start: string,
  end: string,
  metric: Metric = "steps"
) {
  const { field } = METRICS[metric];
  let total = 0;
  let daysWithData = 0;
  let best: { date: string; value: number } | null = null;
  for (const [date, d] of days) {
    if (date < start || date > end) continue;
    const value = d[field];
    total += value;
    daysWithData += 1;
    if (!best || value > best.value) best = { date, value };
  }
  const average = daysWithData ? Math.round(total / daysWithData) : null;
  return { total, daysWithData, average, best };
}

export function buildBars(
  period: Period,
  start: string,
  end: string,
  days: Map<string, DayEntry>,
  metric: Metric = "steps"
): Bar[] {
  const bars: Bar[] = [];
  if (period === "D" || period === "W" || period === "M") {
    for (let d = start; d <= end; d = addDays(d, 1)) {
      const dayOfMonth = Number(d.slice(8));
      bars.push({
        key: d,
        start: d,
        end: d,
        label:
          period === "M"
            ? dayOfMonth % 7 === 1 ? String(dayOfMonth) : ""
            : formatDay(d, { weekday: "short" }),
        name: formatDay(d, { weekday: "short", day: "numeric", month: "short" }),
        value: days.get(d)?.[METRICS[metric].field] ?? null,
      });
    }
    return bars;
  }

  let s = start;
  let lastMonth = "";
  while (s <= end) {
    const next = period === "Y" ? monthStart(s, 1) : addDays(weekStart(s), 7);
    const last = addDays(next, -1);
    const e = last < end ? last : end;
    const month = s.slice(0, 7);
    const day = { day: "numeric", month: "short" } as const;
    bars.push({
      key: s,
      start: s,
      end: e,
      label:
        period === "Y"
          ? formatDay(s, { month: "narrow" })
          : month !== lastMonth ? formatDay(s, { month: "short" }) : "",
      name:
        period === "Y"
          ? formatDay(s, { month: "long", year: "numeric" })
          : `${formatDay(s, day)} – ${formatDay(e, day)}`,
      value: summarize(days, s, e, metric).average,
    });
    lastMonth = month;
    s = next;
  }
  return bars;
}

export type SyncStatus = "synced" | "behind" | "missing" | "history";

/** How one day in Fit & Lit compares with Google Health. */
export function syncStatus(
  date: string,
  day: DayEntry,
  today: string,
  metric: Metric = "steps"
): SyncStatus {
  if (day.counted) {
    // Compared as shown, so a few metres' difference doesn't look like a fault.
    const { field, format } = METRICS[metric];
    return day.google && format(day.google[field]) !== format(day[field]) ? "behind" : "synced";
  }
  // Sync covers the last 7 days; anything older is only shown, never scored.
  return date >= addDays(today, -6) ? "missing" : "history";
}

const PLATFORMS: Record<string, string> = {
  HEALTH_KIT: "Apple Health",
  HEALTH_CONNECT: "Health Connect",
  FITBIT: "Fitbit",
};
export const platformName = (platform: string) => PLATFORMS[platform] ?? "Google Health";
