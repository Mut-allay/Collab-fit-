/**
 * Google Health API (https://health.googleapis.com, v4) — server-side reader
 * for daily steps, active calories and distance.
 *
 * Replaces the Google Fit REST API, which Google is shutting down.
 *
 * Manual entries are never counted: FitSpark only accepts activity that a
 * device or app measured. For each data type we take Google's daily roll-up
 * across all sources (phone, watch, Health Connect apps, ...) and subtract
 * every raw data point whose `dataSource.recordingMethod` is `MANUAL`.
 * If the manual-entry lookup fails for any reason we fall back to the
 * `google-wearables` source family, which Google documents as excluding
 * manually logged data — so a failure can under-count but never let typed-in
 * numbers through.
 */

export const HEALTH_API_BASE = 'https://health.googleapis.com/v4';

/** Read-only access to steps, energy burned and distance. */
export const HEALTH_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
];

/** Stored on the user doc so we can tell Health-API tokens from old Google Fit tokens. */
export const HEALTH_API_VERSION = 'google-health-v4';

/**
 * Per metric: API data type id, the snake_case name used in list filters,
 * and how to read a value from a roll-up / raw data point.
 */
export const METRICS = {
  steps: {
    dataType: 'steps',
    filterField: 'steps',
    fromRollup: (p) => Number(p.steps?.countSum ?? 0),
    fromPoint: (p) => Number(p.steps?.count ?? 0),
    interval: (p) => p.steps?.interval,
  },
  calories: {
    dataType: 'active-energy-burned',
    filterField: 'active_energy_burned',
    fromRollup: (p) => Number(p.activeEnergyBurned?.kcalSum ?? 0),
    fromPoint: (p) => Number(p.activeEnergyBurned?.kcal ?? 0),
    interval: (p) => p.activeEnergyBurned?.interval,
  },
  distanceMeters: {
    dataType: 'distance',
    filterField: 'distance',
    // API reports millimetres
    fromRollup: (p) => Number(p.distance?.millimetersSum ?? 0) / 1000,
    fromPoint: (p) => Number(p.distance?.millimeters ?? 0) / 1000,
    interval: (p) => p.distance?.interval,
  },
};

const MAX_PAGES = 50;

/** 'YYYY-MM-DD' → google.type.Date */
function toApiDate(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

/** google.type.Date / CivilDateTime → 'YYYY-MM-DD' */
function fromApiDate(civil) {
  const d = civil?.date ?? civil;
  if (!d?.year || !d?.month || !d?.day) return null;
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.year}-${pad(d.month)}-${pad(d.day)}`;
}

/** Add days to a 'YYYY-MM-DD' string (calendar arithmetic, timezone-free). */
export function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * `request` is `(opts) => Promise<{ data }>` with gaxios-style opts
 * ({ url, method, data, params }) — e.g. an authorised OAuth2Client's
 * `request` bound to it. Injected so the logic can be unit-tested.
 */
async function dailyRollUp(request, dataType, startDate, endDate, dataSourceFamily) {
  const byDate = new Map();
  let pageToken;
  for (let page = 0; page < MAX_PAGES; page++) {
    const body = {
      range: {
        start: { date: toApiDate(startDate) },
        end: { date: toApiDate(endDate) },
      },
      windowSizeDays: 1,
      ...(dataSourceFamily ? { dataSourceFamily } : {}),
      ...(pageToken ? { pageToken } : {}),
    };
    const { data } = await request({
      url: `${HEALTH_API_BASE}/users/me/dataTypes/${dataType}/dataPoints:dailyRollUp`,
      method: 'POST',
      data: body,
    });
    for (const point of data?.rollupDataPoints ?? []) {
      const date = fromApiDate(point.civilStartTime);
      if (date) byDate.set(date, point);
    }
    pageToken = data?.nextPageToken;
    if (!pageToken) break;
  }
  return byDate;
}

/** Sum of manually-entered values per civil date for one metric. */
async function manualTotals(request, metric, startDate, endDate) {
  const totals = new Map();
  const filter =
    `${metric.filterField}.interval.civil_start_time >= "${startDate}" AND ` +
    `${metric.filterField}.interval.civil_start_time < "${endDate}"`;
  let pageToken;
  for (let page = 0; page < MAX_PAGES; page++) {
    const { data } = await request({
      url: `${HEALTH_API_BASE}/users/me/dataTypes/${metric.dataType}/dataPoints`,
      method: 'GET',
      params: { filter, pageSize: 10000, ...(pageToken ? { pageToken } : {}) },
    });
    for (const point of data?.dataPoints ?? []) {
      if (point.dataSource?.recordingMethod !== 'MANUAL') continue;
      const date = fromApiDate(metric.interval(point)?.civilStartTime);
      if (!date) continue;
      totals.set(date, (totals.get(date) ?? 0) + metric.fromPoint(point));
    }
    pageToken = data?.nextPageToken;
    if (!pageToken) return totals;
  }
  throw new Error(`Too many pages listing ${metric.dataType} data points`);
}

/** Daily totals for one metric with manual entries removed. */
async function deviceOnlyDailyTotals(request, metric, startDate, endDate, log) {
  try {
    const [rollups, manual] = await Promise.all([
      dailyRollUp(request, metric.dataType, startDate, endDate),
      manualTotals(request, metric, startDate, endDate),
    ]);
    const result = new Map();
    for (const [date, point] of rollups) {
      const value = metric.fromRollup(point) - (manual.get(date) ?? 0);
      result.set(date, Math.max(0, value));
    }
    return result;
  } catch (err) {
    // Auth problems (revoked grant, bad client config, missing scope) would
    // fail the fallback too — surface them to the caller instead. Same for an
    // account with no Google Health profile.
    if (isAuthError(err) || isAccountNotLinkedError(err)) throw err;
    log(
      `Health API: all-sources minus manual failed for ${metric.dataType} ` +
        `(${err.message}); falling back to google-wearables`,
    );
    const rollups = await dailyRollUp(
      request,
      metric.dataType,
      startDate,
      endDate,
      'users/me/dataSourceFamilies/google-wearables',
    );
    const result = new Map();
    for (const [date, point] of rollups) result.set(date, Math.max(0, metric.fromRollup(point)));
    return result;
  }
}

/**
 * Daily activity for [startDate, endDate) — dates are 'YYYY-MM-DD' in the
 * user's own (civil) time zone. Returns one entry per date that has any data:
 * `[{ date, steps, calories, distanceMeters }]`, values rounded to integers.
 */
export async function fetchDailyActivity(request, startDate, endDate, log = console.warn) {
  const keys = Object.keys(METRICS);
  const perMetric = await Promise.all(
    keys.map((k) => deviceOnlyDailyTotals(request, METRICS[k], startDate, endDate, log)),
  );

  const dates = new Set(perMetric.flatMap((m) => [...m.keys()]));
  return [...dates].sort().map((date) => {
    const entry = { date };
    keys.forEach((k, i) => {
      entry[k] = Math.round(perMetric[i].get(date) ?? 0);
    });
    return entry;
  });
}

/** 401/403 from the API, or an OAuth error from the token endpoint. */
export function isAuthError(err) {
  const status = err?.response?.status;
  return status === 401 || status === 403 || typeof err?.response?.data?.error === 'string';
}

/**
 * The user granted access, but their Google account has no Google Health
 * profile yet (400 FAILED_PRECONDITION, reason ACCOUNT_NOT_LINKED). They must
 * set up the Google Health app; reconnecting does not help.
 */
export function isAccountNotLinkedError(err) {
  const apiError = err?.response?.data?.error;
  if (err?.response?.status !== 400 || typeof apiError !== 'object') return false;
  return (
    (apiError?.details ?? []).some((d) => d.reason === 'ACCOUNT_NOT_LINKED') ||
    /not linked to Google Health/i.test(apiError?.message ?? '')
  );
}

/** True when the granted scope string includes everything we need. */
export function hasRequiredScopes(grantedScope) {
  const granted = new Set(String(grantedScope || '').split(/\s+/));
  return HEALTH_SCOPES.every((s) => granted.has(s));
}
