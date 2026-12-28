import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchHistoryChunk, addDays } from './googleHealth.js';
import { HISTORY_DAYS, refreshHistory } from './history.js';

const TODAY = '2026-12-29';
const civil = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return { date: { year, month, day } };
};
const ymd = ({ date: d }) =>
  `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;

/** Google with `steps` on every day; `fail(start)` may throw for a roll-up. */
function fakeGoogle({ steps = 5000, points = [], fail = () => {} } = {}) {
  const ranges = [];
  const request = async (opts) => {
    const type = opts.url.match(/dataTypes\/([^/]+)\//)[1];
    if (!opts.url.endsWith(':dailyRollUp')) {
      return { data: { dataPoints: type === 'steps' ? points : [] } };
    }
    const [start, end] = [ymd(opts.data.range.start), ymd(opts.data.range.end)];
    fail(start);
    if (type !== 'steps') return { data: {} };
    ranges.push([start, end]);
    const rollupDataPoints = [];
    for (let d = start; d < end && d <= TODAY; d = addDays(d, 1)) {
      rollupDataPoints.push({ civilStartTime: civil(d), steps: { countSum: String(steps) } });
    }
    return { data: { rollupDataPoints } };
  };
  return { request, ranges };
}

test('first read covers the whole period in chunks Google allows, without gaps', async () => {
  const { request, ranges } = fakeGoogle();
  const h = await refreshHistory(request, null, TODAY);
  assert.equal(h.complete, true);
  assert.equal(Object.keys(h.days).length, HISTORY_DAYS + 1);
  for (const [s, e] of ranges) assert.ok((Date.parse(e) - Date.parse(s)) / 86_400_000 <= 90);
  for (let i = 1; i < ranges.length; i++) assert.equal(ranges[i][1], ranges[i - 1][0]);
});

test('later reads only fetch recent days and update them', async () => {
  const first = await refreshHistory(fakeGoogle().request, null, addDays(TODAY, -1));
  const { request, ranges } = fakeGoogle({ steps: 7000 });
  const h = await refreshHistory(request, first, TODAY);
  assert.equal(ranges.length, 1);
  assert.equal(h.days[TODAY].steps, 7000);
  assert.equal(h.days['2026-10-01'].steps, 5000);
});

test('a failure part-way keeps what was read and resumes next time', async () => {
  const boom = (start) => {
    if (start < '2026-09-01') throw new Error('quota');
  };
  const partial = await refreshHistory(fakeGoogle({ fail: boom }).request, null, TODAY);
  assert.equal(partial.complete, false);
  assert.ok(partial.days[TODAY]);
  const h = await refreshHistory(fakeGoogle().request, partial, TODAY);
  assert.equal(h.complete, true);
  assert.equal(Object.keys(h.days).length, HISTORY_DAYS + 1);

  const always = fakeGoogle({ fail: () => { throw new Error('down'); } });
  await assert.rejects(refreshHistory(always.request, null, TODAY), /down/);
});

test('a chunk removes typed-in steps and notes where steps came from', async () => {
  const at = (count, recordingMethod, platform, endTime) => ({
    dataSource: { recordingMethod, platform },
    steps: { count, interval: { civilStartTime: civil('2026-12-28'), endTime } },
  });
  const { request } = fakeGoogle({
    points: [
      at('4000', 'UNKNOWN', 'HEALTH_KIT', '2026-12-28T18:00:00Z'),
      at('1000', 'MANUAL', 'FITBIT', '2026-12-28T20:00:00Z'),
    ],
  });
  const { days, latest } = await fetchHistoryChunk(request, '2026-12-28', '2026-12-29');
  assert.deepEqual(days['2026-12-28'], {
    steps: 4000, calories: 0, distanceMeters: 0, manualSteps: 1000, sources: ['HEALTH_KIT'],
  });
  assert.deepEqual(latest, { time: '2026-12-28T18:00:00Z', platform: 'HEALTH_KIT' });
});

test('waits and retries when Google says too many requests', async () => {
  let failures = 2;
  const { request } = fakeGoogle({
    fail: () => {
      if (failures-- > 0) throw Object.assign(new Error('slow down'), { response: { status: 429 } });
    },
  });
  const { days } = await fetchHistoryChunk(request, '2026-12-28', '2026-12-29', 1);
  assert.equal(days['2026-12-28'].steps, 5000);
});
