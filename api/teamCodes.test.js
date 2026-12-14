import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODE_ALPHABET, RateLimiter, TeamCodeError, createJoinCode, formatJoinCode,
  generateJoinCode, joinTeamWithCode, normalizeJoinCode,
} from './teamCodes.js';

// ── Minimal in-memory Firestore (enough for these transactions) ─────────────
const DELETE = Symbol('delete');
const FieldValue = {
  serverTimestamp: () => 'ts',
  delete: () => DELETE,
  arrayUnion: (...items) => ({ arrayUnion: items }),
};

function fakeDb(initial) {
  const store = new Map(Object.entries(initial));
  const ref = (path) => ({ path });
  const apply = (path, data, merge) => {
    const next = merge ? { ...(store.get(path) || {}) } : {};
    for (const [k, v] of Object.entries(data)) {
      if (v === DELETE) delete next[k];
      else if (v && v.arrayUnion) next[k] = [...new Set([...(next[k] || []), ...v.arrayUnion])];
      else next[k] = v;
    }
    store.set(path, next);
  };
  return {
    store,
    collection: (name) => ({ doc: (id) => ref(`${name}/${id}`) }),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: async (r) => {
          if (writes.length) throw new Error('read after write');
          const data = store.get(r.path);
          return { exists: data !== undefined, data: () => data };
        },
        set: (r, d) => writes.push(() => apply(r.path, d, false)),
        update: (r, d) => writes.push(() => {
          if (!store.has(r.path)) throw new Error(`no doc ${r.path}`);
          apply(r.path, d, true);
        }),
        delete: (r) => writes.push(() => store.delete(r.path)),
      };
      const result = await fn(tx);
      writes.forEach((w) => w());
      return result;
    },
  };
}

const seq = (...values) => { let i = 0; return () => values[i++ % values.length]; };

const base = () => ({
  'teams/t1': { name: 'Runners', leaderId: 'lead', memberIds: ['lead'], isActive: true, joinCode: 'ABC234' },
  'teamJoinCodes/ABC234': { teamId: 't1' },
  'users/lead': { teamId: 't1' },
  'users/u2': {},
});

// ── Codes ──────────────────────────────────────────────────────────────────
test('codes use the readable alphabet and normalise typed input', () => {
  const code = generateJoinCode();
  assert.match(code, new RegExp(`^[${CODE_ALPHABET}]{6}$`));
  assert.equal(normalizeJoinCode(' abc-234 '), 'ABC234');
  assert.equal(normalizeJoinCode('ABC23O'), null); // letter O is not used
  assert.equal(normalizeJoinCode('ABC2'), null);
  assert.equal(normalizeJoinCode(42), null);
  assert.equal(formatJoinCode('ABC234'), 'ABC-234');
});

test('rate limiter allows the limit, then blocks until the window passes', () => {
  const rl = new RateLimiter(2, 1000);
  assert.equal(rl.hit('u', 0), true);
  assert.equal(rl.hit('u', 10), true);
  assert.equal(rl.hit('u', 20), false);
  assert.equal(rl.hit('other', 20), true);
  assert.equal(rl.hit('u', 1000), true);
});

// ── Joining ────────────────────────────────────────────────────────────────
test('joining adds the user to the team and clears their saved code', async () => {
  const db = fakeDb({ ...base(), 'users/u2': { joinCode: 'ABC234' } });
  const result = await joinTeamWithCode(db, FieldValue, 'u2', 'abc-234');
  assert.deepEqual(result, { teamId: 't1', teamName: 'Runners', alreadyMember: false });
  assert.deepEqual(db.store.get('teams/t1').memberIds, ['lead', 'u2']);
  assert.equal(db.store.get('users/u2').teamId, 't1');
  assert.equal('joinCode' in db.store.get('users/u2'), false);
});

test('joining twice is harmless', async () => {
  const db = fakeDb(base());
  await joinTeamWithCode(db, FieldValue, 'u2', 'ABC234');
  const again = await joinTeamWithCode(db, FieldValue, 'u2', 'ABC234');
  assert.equal(again.alreadyMember, true);
  assert.deepEqual(db.store.get('teams/t1').memberIds, ['lead', 'u2']);
});

const rejects = (promise, status, pattern) =>
  assert.rejects(promise, (err) => err instanceof TeamCodeError && err.status === status && pattern.test(err.message));

test('rejects malformed and unknown codes', async () => {
  const db = fakeDb(base());
  await rejects(joinTeamWithCode(db, FieldValue, 'u2', 'nope'), 400, /6 letters/);
  await rejects(joinTeamWithCode(db, FieldValue, 'u2', 'ZZZ999'), 404, /No team uses that code/);
});

test('rejects a user who is already in another team', async () => {
  const db = fakeDb({
    ...base(),
    'teams/t2': { name: 'Walkers', leaderId: 'x', memberIds: ['x', 'u2'], isActive: true },
    'users/u2': { teamId: 't2' },
  });
  await rejects(joinTeamWithCode(db, FieldValue, 'u2', 'ABC234'), 409, /already in Walkers/);
});

test('ignores a stale teamId pointing at a team the user is not in', async () => {
  const db = fakeDb({ ...base(), 'users/u2': { teamId: 'deleted-team' } });
  const result = await joinTeamWithCode(db, FieldValue, 'u2', 'ABC234');
  assert.equal(result.teamId, 't1');
});

test('rejects full and inactive teams', async () => {
  const full = fakeDb(base());
  await rejects(joinTeamWithCode(full, FieldValue, 'u2', 'ABC234', 1), 409, /full/);

  const inactive = fakeDb({ ...base(), 'teams/t1': { ...base()['teams/t1'], isActive: false } });
  await rejects(joinTeamWithCode(inactive, FieldValue, 'u2', 'ABC234'), 404, /No team/);
});

// ── Creating codes ─────────────────────────────────────────────────────────
test('leader can replace the code; the old code stops working', async () => {
  const db = fakeDb(base());
  const { code, formatted } = await createJoinCode(db, FieldValue, 'lead', 't1', seq(0, 1, 2, 3, 4, 5));
  assert.equal(code, 'ABCDEF');
  assert.equal(formatted, 'ABC-DEF');
  assert.equal(db.store.get('teams/t1').joinCode, 'ABCDEF');
  assert.equal(db.store.get('teamJoinCodes/ABCDEF').teamId, 't1');
  assert.equal(db.store.has('teamJoinCodes/ABC234'), false);
  await rejects(joinTeamWithCode(db, FieldValue, 'u2', 'ABC234'), 404, /No team/);
  assert.equal((await joinTeamWithCode(db, FieldValue, 'u2', 'ABC-DEF')).teamId, 't1');
});

test('skips a code another team already uses', async () => {
  const db = fakeDb({ ...base(), 'teamJoinCodes/AAAAAA': { teamId: 'other' } });
  // First candidate AAAAAA is taken, second is BBBBBB.
  const pick = seq(0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1);
  const { code } = await createJoinCode(db, FieldValue, 'lead', 't1', pick);
  assert.equal(code, 'BBBBBB');
  assert.equal(db.store.get('teamJoinCodes/AAAAAA').teamId, 'other');
});

test('only the leader can create a code', async () => {
  const db = fakeDb(base());
  await rejects(createJoinCode(db, FieldValue, 'u2', 't1'), 403, /Only the team leader/);
  await rejects(createJoinCode(db, FieldValue, 'lead', 'missing'), 404, /not found/);
  await rejects(createJoinCode(db, FieldValue, 'lead', 'a/b'), 400, /Invalid/);
});
