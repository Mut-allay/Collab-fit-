import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchDailyActivity, hasRequiredScopes, isAccountNotLinkedError, addDays, HEALTH_SCOPES } from './googleHealth.js';

const civil = (date) => {
  const [year, month, day] = date.split('-').map(Number);
  return { date: { year, month, day } };
};

const rollupPoint = (date, values) => ({ civilStartTime: civil(date), ...values });

const rawPoint = (field, value, date, recordingMethod) => ({
  dataSource: { recordingMethod },
  [field]: { ...value, interval: { civilStartTime: civil(date) } },
});

/** Fake Google Health API keyed by data type. */
function fakeApi({ rollups, points, failList = false, wearables = {} }) {
  const calls = [];
  const request = async (opts) => {
    calls.push(opts);
    const type = opts.url.match(/dataTypes\/([^/]+)\/dataPoints/)[1];
    if (opts.url.endsWith(':dailyRollUp')) {
      const fromWearables = opts.data.dataSourceFamily?.endsWith('google-wearables');
      const src = fromWearables ? wearables : rollups;
      return { data: { rollupDataPoints: src[type] ?? [] } };
    }
    if (failList) {
      const err = new Error('bad filter');
      err.response = { status: 400 };
      throw err;
    }
    return { data: { dataPoints: points[type] ?? [] } };
  };
  return { request, calls };
}

const rollups = {
  steps: [
    rollupPoint('2026-12-10', { steps: { countSum: '9000' } }),
    rollupPoint('2026-12-11', { steps: { countSum: '4000' } }),
  ],
  'active-energy-burned': [rollupPoint('2026-12-10', { activeEnergyBurned: { kcalSum: 450.6 } })],
  distance: [rollupPoint('2026-12-10', { distance: { millimetersSum: '6500000' } })],
};

test('subtracts manually entered data and keeps device data', async () => {
  const { request } = fakeApi({
    rollups,
    points: {
      steps: [
        rawPoint('steps', { count: '3000' }, '2026-12-10', 'MANUAL'),
        rawPoint('steps', { count: '6000' }, '2026-12-10', 'PASSIVELY_MEASURED'),
        rawPoint('steps', { count: '5000' }, '2026-12-11', 'MANUAL'), // more than rollup → clamps to 0
      ],
      'active-energy-burned': [
        rawPoint('activeEnergyBurned', { kcal: 100 }, '2026-12-10', 'MANUAL'),
      ],
    },
  });

  const days = await fetchDailyActivity(request, '2026-12-06', '2026-12-14', () => {});
  assert.deepEqual(days, [
    { date: '2026-12-10', steps: 6000, calories: 351, distanceMeters: 6500 },
    { date: '2026-12-11', steps: 0, calories: 0, distanceMeters: 0 },
  ]);
});

test('falls back to google-wearables (no manual data) when listing fails', async () => {
  const logs = [];
  const { request, calls } = fakeApi({
    rollups,
    points: {},
    failList: true,
    wearables: { steps: [rollupPoint('2026-12-10', { steps: { countSum: '7000' } })] },
  });

  const days = await fetchDailyActivity(request, '2026-12-06', '2026-12-14', (m) => logs.push(m));
  assert.deepEqual(days, [{ date: '2026-12-10', steps: 7000, calories: 0, distanceMeters: 0 }]);
  assert.equal(logs.length, 3);
  assert.ok(
    calls.some((c) => c.data?.dataSourceFamily === 'users/me/dataSourceFamilies/google-wearables'),
  );
});

test('sends the documented request shapes', async () => {
  const { request, calls } = fakeApi({ rollups: {}, points: {} });
  await fetchDailyActivity(request, '2026-12-06', '2026-12-14', () => {});

  const roll = calls.find((c) => c.url.includes('/steps/dataPoints:dailyRollUp'));
  assert.equal(roll.method, 'POST');
  assert.equal(roll.url, 'https://health.googleapis.com/v4/users/me/dataTypes/steps/dataPoints:dailyRollUp');
  assert.deepEqual(roll.data.range, {
    start: { date: { year: 2026, month: 12, day: 6 } },
    end: { date: { year: 2026, month: 12, day: 14 } },
  });
  assert.equal(roll.data.windowSizeDays, 1);

  const list = calls.find((c) => c.method === 'GET' && c.url.includes('/active-energy-burned/'));
  assert.equal(
    list.params.filter,
    'active_energy_burned.interval.civil_start_time >= "2026-12-06" AND ' +
      'active_energy_burned.interval.civil_start_time < "2026-12-14"',
  );
});

test('follows pagination', async () => {
  let page = 0;
  const request = async (opts) => {
    if (opts.url.endsWith(':dailyRollUp') && opts.url.includes('/steps/')) {
      page++;
      return page === 1
        ? { data: { rollupDataPoints: [rollupPoint('2026-12-10', { steps: { countSum: '1' } })], nextPageToken: 'p2' } }
        : { data: { rollupDataPoints: [rollupPoint('2026-12-11', { steps: { countSum: '2' } })] } };
    }
    return { data: {} };
  };
  const days = await fetchDailyActivity(request, '2026-12-06', '2026-12-14', () => {});
  assert.deepEqual(days.map((d) => d.steps), [1, 2]);
});

test('scope check and date helper', () => {
  assert.ok(hasRequiredScopes(`openid ${HEALTH_SCOPES[0]}`));
  assert.ok(!hasRequiredScopes('openid'));
  assert.ok(!hasRequiredScopes(undefined));
  assert.equal(addDays('2026-12-30', 3), '2027-01-02');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('auth errors are not swallowed by the fallback', async () => {
  const request = async () => {
    const err = new Error('Invalid Credentials');
    err.response = { status: 401, data: {} };
    throw err;
  };
  const logs = [];
  await assert.rejects(fetchDailyActivity(request, '2026-12-06', '2026-12-14', (m) => logs.push(m)), /Invalid Credentials/);
  assert.equal(logs.length, 0);
});

test('an account without Google Health is reported, not retried', async () => {
  const notLinked = (error) => Object.assign(new Error('x'), { response: { status: 400, data: { error } } });
  const byReason = notLinked({ details: [{ reason: 'ACCOUNT_NOT_LINKED' }] });
  const byMessage = notLinked({ message: 'The account is not linked to Google Health.' });
  assert.ok(isAccountNotLinkedError(byReason));
  assert.ok(isAccountNotLinkedError(byMessage));
  assert.ok(!isAccountNotLinkedError(notLinked({ message: 'bad filter' })));
  assert.ok(!isAccountNotLinkedError(new Error('network')));

  const bodies = [];
  const request = async (opts) => {
    bodies.push(opts.data);
    throw byMessage;
  };
  await assert.rejects(fetchDailyActivity(request, '2026-12-10', '2026-12-12', () => {}), byMessage);
  assert.ok(bodies.every((b) => !b?.dataSourceFamily));
});
