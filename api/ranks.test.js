import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRanks, rankRows, shortName } from './ranks.js';

const snapshot = {
  totals: new Map([
    ['me', { steps: 700, calories: 90 }],
    ['ann', { steps: 1000, calories: 10 }],
    ['ben', { steps: 900, calories: 20 }],
    ['cat', { steps: 0, calories: 0 }],
  ]),
  names: new Map([['me', 'Mutale Mwansa'], ['ann', 'Ann Banda'], ['ben', 'ben@example.com'], ['cat', 'Cat']]),
  teams: [
    { id: 't1', name: 'Striders', memberIds: ['me', 'cat'] },
    { id: 't2', name: 'Raisers', memberIds: ['ann'] },
  ],
  companies: [
    { id: 'c1', name: 'Small Co', memberIds: ['me'] },
    { id: 'c2', name: 'Big Co', memberIds: ['ann', 'cat'] },
  ],
};

test('ranks a person among everyone, in their team and at work', () => {
  const r = buildRanks('me', snapshot);
  assert.equal(r.everyone.rank, 3);
  assert.equal(r.everyone.of, 3); // people with no steps aren't ranked
  assert.deepEqual(r.everyone.ahead, { name: 'A runner', gap: 200 });
  assert.equal(r.everyone.rows[0].name, 'Ann B.');
  assert.equal(r.team.rank, 1);
  assert.equal(r.team.of, 2);
  assert.equal(r.teams.rank, 2);
  assert.equal(r.companies.rank, 1); // 700 average beats 500
});

test('calories rank separately, and someone with nothing yet has no rank', () => {
  assert.equal(buildRanks('me', snapshot, 'calories').everyone.rank, 1);
  const cat = buildRanks('cat', snapshot);
  assert.equal(cat.everyone.rank, null);
  assert.equal(cat.team.rank, null);
  assert.equal(cat.team.rows.length, 2);
  const outsider = buildRanks('nobody', snapshot);
  assert.equal(outsider.team, null);
  assert.equal(outsider.company, null);
  assert.equal(outsider.teams.rank, null);
});

test('ties share a rank, and names never leak an email', () => {
  assert.deepEqual(rankRows([{ id: 'a', score: 5 }, { id: 'b', score: 5 }, { id: 'c', score: 1 }]).map((r) => r.rank), [1, 1, 3]);
  assert.equal(shortName('someone@example.com'), 'A runner');
  assert.equal(shortName(''), 'A runner');
  assert.equal(shortName('Ama'), 'Ama');
});

test('someone far down the table still sees themselves', () => {
  const totals = new Map(Array.from({ length: 30 }, (_, i) => [`u${i}`, { steps: 1000 - i, calories: 0 }]));
  const r = buildRanks('u24', { totals, names: new Map(), teams: [], companies: [] });
  assert.equal(r.everyone.rank, 25);
  assert.equal(r.everyone.rows.length, 13);
  assert.deepEqual(r.everyone.rows.filter((x) => x.me).map((x) => x.rank), [25]);
});
