import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ChallengeError, addDays, computeStandings, createChallenge, joinChallengeWithCode,
  validateChallengeInput,
} from './challenges.js';
import { FieldValue, fakeDb, seq } from './testing/fakeFirestore.js';

const TODAY = '2026-12-14';

const base = () => ({
  'teams/t1': { name: 'Runners', leaderId: 'lead1', memberIds: ['lead1', 'm1'] },
  'teams/t2': { name: 'Walkers', leaderId: 'lead2', memberIds: ['lead2'] },
  'users/lead1': { teamId: 't1' },
  'users/m1': { teamId: 't1' },
  'users/lead2': { teamId: 't2' },
  'users/solo': {},
});

const input = { name: ' December Dash ', metric: 'steps', startDate: '2026-12-15', endDate: '2026-12-31' };

const rejects = (promise, status, pattern) =>
  assert.rejects(promise, (err) => err instanceof ChallengeError && err.status === status && pattern.test(err.message));

test('validates name, metric and dates', () => {
  assert.deepEqual(validateChallengeInput(input, TODAY), { ...input, name: 'December Dash' });
  assert.throws(() => validateChallengeInput({ ...input, name: '' }, TODAY), /name/);
  assert.throws(() => validateChallengeInput({ ...input, metric: 'pushups' }, TODAY), /steps, distance or calories/);
  assert.throws(() => validateChallengeInput({ ...input, startDate: '2026-02-30' }, TODAY), /start and end/);
  assert.throws(() => validateChallengeInput({ ...input, startDate: '2026-12-01' }, TODAY), /past/);
  assert.throws(() => validateChallengeInput({ ...input, endDate: '2026-12-10' }, TODAY), /after the start/);
  assert.throws(() => validateChallengeInput({ ...input, endDate: addDays('2026-12-15', 92) }, TODAY), /92 days/);
});

test('a team leader starts a battle and gets a code', async () => {
  const db = fakeDb(base());
  const result = await createChallenge(db, FieldValue, 'lead1', input, TODAY, seq(0, 1, 2, 23, 24, 25));
  assert.equal(result.code, 'ABC234');
  assert.equal(result.formatted, 'ABC-234');
  const challenge = db.store.get(`challenges/${result.challengeId}`);
  assert.equal(challenge.name, 'December Dash');
  assert.deepEqual(challenge.teamIds, ['t1']);
  assert.equal(challenge.finalized, false);
  assert.deepEqual(db.store.get('challengeJoinCodes/ABC234').challengeId, result.challengeId);
});

test('only a team leader can start a battle', async () => {
  const db = fakeDb(base());
  await rejects(createChallenge(db, FieldValue, 'm1', input, TODAY), 403, /leader/);
  await rejects(createChallenge(db, FieldValue, 'solo', input, TODAY), 409, /team first/);
});

test('another leader joins with the code, once', async () => {
  const db = fakeDb(base());
  const { code, challengeId } = await createChallenge(db, FieldValue, 'lead1', input, TODAY);
  const joined = await joinChallengeWithCode(db, FieldValue, 'lead2', code.toLowerCase(), TODAY);
  assert.equal(joined.alreadyIn, false);
  assert.deepEqual(db.store.get(`challenges/${challengeId}`).teamIds, ['t1', 't2']);
  const again = await joinChallengeWithCode(db, FieldValue, 'lead2', code, TODAY);
  assert.equal(again.alreadyIn, true);
  assert.equal(db.store.get(`challenges/${challengeId}`).teams.length, 2);
});

test('joining rejects bad codes, finished or full battles, and non-leaders', async () => {
  const db = fakeDb(base());
  const { code, challengeId } = await createChallenge(db, FieldValue, 'lead1', input, TODAY);
  await rejects(joinChallengeWithCode(db, FieldValue, 'lead2', 'nope', TODAY), 400, /6 letters/);
  await rejects(joinChallengeWithCode(db, FieldValue, 'lead2', 'ZZZ999', TODAY), 404, /No battle/);
  await rejects(joinChallengeWithCode(db, FieldValue, 'lead2', code, TODAY, 1), 409, /full/);
  await rejects(joinChallengeWithCode(db, FieldValue, 'lead2', code, '2027-01-02'), 409, /finished/);
  db.store.set('users/m2', { teamId: 't2' });
  db.store.get('teams/t2').memberIds.push('m2');
  await rejects(joinChallengeWithCode(db, FieldValue, 'm2', code, TODAY), 403, /leader/);
  assert.deepEqual(db.store.get(`challenges/${challengeId}`).teamIds, ['t1']);
});

test('standings add up each member over the battle dates, best first', async () => {
  const logs = { lead1: 5000, m1: 7000, lead2: 15000 };
  const calls = [];
  const standings = await computeStandings(
    {
      metric: 'distance', startDate: '2026-12-01', endDate: '2026-12-31', teamIds: ['t1', 't2', 'gone'],
      teams: [{ teamId: 'gone', teamName: 'Old name' }],
    },
    TODAY,
    {
      loadTeam: async (id) => base()[`teams/${id}`] ?? null,
      sumForUser: async (uid, start, end, field) => {
        calls.push([uid, start, end, field]);
        return logs[uid] ?? 0;
      },
    },
  );
  assert.deepEqual(standings.map((s) => [s.teamName, s.total, s.memberCount]), [
    ['Walkers', 15000, 1],
    ['Runners', 12000, 2],
    ['Old name', 0, 0],
  ]);
  // Counts up to today, not the future end date, and reads the metric's field.
  assert.deepEqual(calls[0], ['lead1', '2026-12-01', TODAY, 'distanceMeters']);
});

test('a battle that has not started scores zero without reading logs', async () => {
  let reads = 0;
  const standings = await computeStandings(
    { metric: 'steps', startDate: '2026-12-20', endDate: '2026-12-31', teamIds: ['t1'] },
    TODAY,
    { loadTeam: async (id) => base()[`teams/${id}`], sumForUser: async () => { reads++; return 1; } },
  );
  assert.equal(reads, 0);
  assert.equal(standings[0].total, 0);
});
