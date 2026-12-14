import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CompanyError, computeCompanyLeaderboard, createCompany, joinCompanyWithCode, leaveCompany,
  monthRange, previousMonthId, regenerateCompanyCode,
} from './companies.js';
import { FieldValue, fakeDb, seq } from './testing/fakeFirestore.js';

const rejects = (promise, status, pattern) =>
  assert.rejects(promise, (err) => err instanceof CompanyError && err.status === status && pattern.test(err.message));

const users = () => ({ 'users/a': {}, 'users/b': {}, 'users/c': {} });

test('month helpers', () => {
  assert.deepEqual(monthRange('2026-02'), { start: '2026-02-01', end: '2026-02-28' });
  assert.deepEqual(monthRange('2028-02'), { start: '2028-02-01', end: '2028-02-29' });
  assert.equal(previousMonthId('2027-01'), '2026-12');
});

test('creating a company makes you its admin and gives a code', async () => {
  const db = fakeDb(users());
  const r = await createCompany(db, FieldValue, 'a', { name: '  Acme   Mining ', department: ' Finance ' }, seq(0, 1, 2, 23, 24, 25));
  assert.equal(r.name, 'Acme Mining');
  assert.equal(r.formatted, 'ABC-234');
  const company = db.store.get(`companies/${r.companyId}`);
  assert.deepEqual(company.adminIds, ['a']);
  assert.deepEqual(company.memberIds, ['a']);
  assert.equal(db.store.get('users/a').companyId, r.companyId);
  assert.equal(db.store.get('users/a').department, 'Finance');
  assert.equal(db.store.get('companyJoinCodes/ABC234').companyId, r.companyId);
});

test('company names are checked', async () => {
  const db = fakeDb(users());
  await rejects(createCompany(db, FieldValue, 'a', { name: 'x' }), 400, /company name/);
  await rejects(createCompany(db, FieldValue, 'a', { name: 'x'.repeat(61) }), 400, /60/);
});

test('colleagues join with the code; you can only be in one company', async () => {
  const db = fakeDb(users());
  const { code, companyId } = await createCompany(db, FieldValue, 'a', { name: 'Acme' });
  const joined = await joinCompanyWithCode(db, FieldValue, 'b', code, 'Sales');
  assert.equal(joined.alreadyMember, false);
  assert.deepEqual(db.store.get(`companies/${companyId}`).memberIds, ['a', 'b']);
  assert.equal(db.store.get('users/b').department, 'Sales');

  const other = await createCompany(db, FieldValue, 'c', { name: 'Other' });
  await rejects(joinCompanyWithCode(db, FieldValue, 'b', other.code), 409, /already in Acme/);
  await rejects(createCompany(db, FieldValue, 'b', { name: 'Third' }), 409, /already in Acme/);
  await rejects(joinCompanyWithCode(db, FieldValue, 'b', 'ZZZ999'), 404, /No company/);
  await rejects(joinCompanyWithCode(db, FieldValue, 'b', 'bad'), 400, /6 letters/);
});

test('leaving hands admin on, and the last one out closes the company', async () => {
  const db = fakeDb(users());
  const { code, companyId } = await createCompany(db, FieldValue, 'a', { name: 'Acme' });
  await joinCompanyWithCode(db, FieldValue, 'b', code);

  await leaveCompany(db, FieldValue, 'a');
  let company = db.store.get(`companies/${companyId}`);
  assert.deepEqual(company.memberIds, ['b']);
  assert.deepEqual(company.adminIds, ['b']);
  assert.equal(db.store.get('users/a').companyId, undefined);

  await leaveCompany(db, FieldValue, 'b');
  company = db.store.get(`companies/${companyId}`);
  assert.equal(company.isActive, false);
  assert.equal(db.store.has(`companyJoinCodes/${code}`), false);
  await rejects(joinCompanyWithCode(db, FieldValue, 'c', code), 404, /No company/);
  await rejects(leaveCompany(db, FieldValue, 'b'), 409, /not in a company/);
});

test('only admins can replace the code; the old one stops working', async () => {
  const db = fakeDb(users());
  const { code, companyId } = await createCompany(db, FieldValue, 'a', { name: 'Acme' }, seq(0));
  await joinCompanyWithCode(db, FieldValue, 'b', code);
  await rejects(regenerateCompanyCode(db, FieldValue, 'b', companyId), 403, /admin/);
  const fresh = await regenerateCompanyCode(db, FieldValue, 'a', companyId, seq(1));
  assert.notEqual(fresh.code, code);
  assert.equal(db.store.has(`companyJoinCodes/${code}`), false);
  await rejects(joinCompanyWithCode(db, FieldValue, 'c', code), 404, /No company/);
  await joinCompanyWithCode(db, FieldValue, 'c', fresh.code);
});

test('the leaderboard ranks colleagues by steps and departments by average', async () => {
  const people = {
    a: { displayName: 'Ana', department: 'Sales' },
    b: { displayName: 'Ben', department: 'sales' },
    c: { email: 'cara@example.com', department: 'Finance' },
    d: { displayName: 'Dan' },
  };
  const steps = { a: 100_000, b: 20_000, c: 90_000, d: 0 };
  const board = await computeCompanyLeaderboard(
    { memberIds: ['a', 'b', 'c', 'd', 'gone'] },
    monthRange('2026-12'),
    {
      loadUser: async (uid) => people[uid] ?? null,
      sumsForUser: async (uid) => ({ steps: steps[uid], distanceMeters: steps[uid] * 0.7, calories: 1 }),
    },
  );
  assert.deepEqual(board.members.map((m) => [m.displayName, m.steps]), [
    ['Ana', 100_000], ['cara', 90_000], ['Ben', 20_000], ['Dan', 0],
  ]);
  assert.deepEqual(board.departments.map((d) => [d.name, d.avgSteps, d.memberCount]), [
    ['Finance', 90_000, 1], ['Sales', 60_000, 2],
  ]);
  assert.equal(board.totalSteps, 210_000);
  assert.equal(board.memberCount, 4);
  assert.equal(board.activeMembers, 3);
  assert.equal(board.avgSteps, 52_500);
});
