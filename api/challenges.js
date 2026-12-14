/**
 * Team battles (challenges).
 *
 * A team leader starts a battle (name, metric, dates) and gets a code. Leaders
 * of other teams enter the code to bring their team in. Every team's total for
 * the metric between the dates is worked out here from dailyActivityLogs, by
 * the existing cron jobs, and stored on the battle as `standings`.
 *
 * Storage (all writes via the Admin SDK; see firestore.rules):
 *   challenges/{id}            the battle, readable by members of its teams
 *   challengeJoinCodes/{CODE}  { challengeId } lookup index, backend-only
 */
import { randomInt } from 'node:crypto';
import { formatJoinCode, generateJoinCode, normalizeJoinCode, CODE_LENGTH } from './teamCodes.js';

export const METRICS = {
  steps: 'steps',
  distance: 'distanceMeters',
  calories: 'calories',
};
export const MAX_CHALLENGE_TEAMS = 8;
export const MAX_CHALLENGE_DAYS = 92;
export const NAME_MAX = 60;
/** Results keep updating for a few days after the end, while late syncs arrive. */
export const SETTLE_DAYS = 3;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ChallengeError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'ChallengeError';
    this.status = status;
  }
}

export function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(start, end) {
  return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000);
}

function isRealDate(s) {
  return typeof s === 'string' && DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
}

/** Checks and cleans what the leader typed. Throws ChallengeError. */
export function validateChallengeInput(input, today) {
  const name = typeof input?.name === 'string' ? input.name.trim() : '';
  if (!name) throw new ChallengeError(400, 'Give the battle a name.');
  if (name.length > NAME_MAX) throw new ChallengeError(400, `Keep the name under ${NAME_MAX} characters.`);
  const metric = input?.metric;
  if (!Object.hasOwn(METRICS, metric)) throw new ChallengeError(400, 'Pick steps, distance or calories.');
  const { startDate, endDate } = input ?? {};
  if (!isRealDate(startDate) || !isRealDate(endDate)) throw new ChallengeError(400, 'Pick a start and end date.');
  if (startDate < addDays(today, -1)) throw new ChallengeError(400, "The battle can't start in the past.");
  if (endDate < startDate) throw new ChallengeError(400, 'The end date must be after the start date.');
  if (daysBetween(startDate, endDate) + 1 > MAX_CHALLENGE_DAYS) {
    throw new ChallengeError(400, `A battle can last at most ${MAX_CHALLENGE_DAYS} days.`);
  }
  return { name, metric, startDate, endDate };
}

/** The team the user leads, read inside a transaction. */
async function teamLedBy(tx, db, uid) {
  const userSnap = await tx.get(db.collection('users').doc(uid));
  const teamId = userSnap.exists ? userSnap.data().teamId : null;
  if (!teamId) throw new ChallengeError(409, 'Join or create a team first.');
  const teamSnap = await tx.get(db.collection('teams').doc(teamId));
  const team = teamSnap.exists ? teamSnap.data() : null;
  if (!team || !Array.isArray(team.memberIds) || !team.memberIds.includes(uid)) {
    throw new ChallengeError(409, 'Join or create a team first.');
  }
  if (team.leaderId !== uid) throw new ChallengeError(403, 'Only your team leader can do this.');
  return { teamId, teamName: team.name || 'Team' };
}

/** Starts a battle for the caller's team. Returns { challengeId, code, formatted }. */
export async function createChallenge(db, FieldValue, uid, input, today, pick = randomInt) {
  const clean = validateChallengeInput(input, today);
  const codes = db.collection('challengeJoinCodes');
  const challengeRef = db.collection('challenges').doc();

  return db.runTransaction(async (tx) => {
    const { teamId, teamName } = await teamLedBy(tx, db, uid);

    let code = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateJoinCode(pick);
      const existing = await tx.get(codes.doc(candidate));
      if (!existing.exists) code = candidate;
    }
    if (!code) throw new ChallengeError(503, 'Could not create a code. Try again.');

    tx.set(challengeRef, {
      ...clean,
      teamIds: [teamId],
      teams: [{ teamId, teamName }],
      standings: [{ teamId, teamName, total: 0, memberCount: 0 }],
      joinCode: code,
      createdBy: uid,
      createdByTeamId: teamId,
      finalized: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(codes.doc(code), { challengeId: challengeRef.id, createdAt: FieldValue.serverTimestamp() });
    return { challengeId: challengeRef.id, code, formatted: formatJoinCode(code) };
  });
}

/** Brings the caller's team into the battle that owns the code. */
export async function joinChallengeWithCode(db, FieldValue, uid, rawCode, today, maxTeams = MAX_CHALLENGE_TEAMS) {
  const code = normalizeJoinCode(rawCode);
  if (!code) {
    throw new ChallengeError(400, `Battle codes are ${CODE_LENGTH} letters and numbers, like ABC-234.`);
  }

  return db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(db.collection('challengeJoinCodes').doc(code));
    if (!codeSnap.exists) throw new ChallengeError(404, 'No battle uses that code.');
    const challengeRef = db.collection('challenges').doc(codeSnap.data().challengeId);
    const challengeSnap = await tx.get(challengeRef);
    const challenge = challengeSnap.exists ? challengeSnap.data() : null;
    if (!challenge || challenge.joinCode !== code) throw new ChallengeError(404, 'No battle uses that code.');

    const { teamId, teamName } = await teamLedBy(tx, db, uid);
    const teamIds = Array.isArray(challenge.teamIds) ? challenge.teamIds : [];
    if (teamIds.includes(teamId)) {
      return { challengeId: challengeRef.id, name: challenge.name, alreadyIn: true };
    }
    if (challenge.endDate < today) throw new ChallengeError(409, 'That battle has already finished.');
    if (teamIds.length >= maxTeams) throw new ChallengeError(409, `This battle is full (${maxTeams} teams).`);

    tx.update(challengeRef, {
      teamIds: FieldValue.arrayUnion(teamId),
      teams: FieldValue.arrayUnion({ teamId, teamName }),
      standings: FieldValue.arrayUnion({ teamId, teamName, total: 0, memberCount: 0 }),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { challengeId: challengeRef.id, name: challenge.name, alreadyIn: false };
  });
}

/**
 * Works out each team's total for a battle.
 *   loadTeam(teamId)                      → { name, memberIds } | null
 *   sumForUser(userId, start, end, field) → number
 * Sorted best first; ties keep join order.
 */
export async function computeStandings(challenge, today, { loadTeam, sumForUser }) {
  const field = METRICS[challenge.metric] ?? 'steps';
  const end = challenge.endDate < today ? challenge.endDate : today;
  const started = challenge.startDate <= today;
  const knownNames = new Map((challenge.teams ?? []).map((t) => [t.teamId, t.teamName]));

  const standings = [];
  for (const teamId of challenge.teamIds ?? []) {
    const team = await loadTeam(teamId);
    const memberIds = Array.isArray(team?.memberIds) ? team.memberIds : [];
    let total = 0;
    if (started) {
      for (const userId of memberIds) total += await sumForUser(userId, challenge.startDate, end, field);
    }
    standings.push({
      teamId,
      teamName: team?.name || knownNames.get(teamId) || 'Team',
      total: Math.round(total),
      memberCount: memberIds.length,
    });
  }
  return standings
    .map((s, i) => ({ s, i }))
    .sort((a, b) => b.s.total - a.s.total || a.i - b.i)
    .map(({ s }) => s);
}

/** Recomputes every battle that is running or settling. */
export async function refreshChallenges(db, FieldValue, today) {
  const snap = await db.collection('challenges').where('finalized', '==', false).get();
  const teamCache = new Map();
  const loadTeam = async (teamId) => {
    if (!teamCache.has(teamId)) {
      const t = await db.collection('teams').doc(teamId).get();
      teamCache.set(teamId, t.exists ? t.data() : null);
    }
    return teamCache.get(teamId);
  };
  const sumForUser = async (userId, start, end, field) => {
    const logs = await db.collection('dailyActivityLogs')
      .where('userId', '==', userId)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .get();
    return logs.docs.reduce((n, d) => n + (Number(d.data()[field]) || 0), 0);
  };

  let updated = 0;
  for (const doc of snap.docs) {
    const challenge = doc.data();
    if (challenge.startDate > today) continue;
    const standings = await computeStandings(challenge, today, { loadTeam, sumForUser });
    const settled = today > addDays(challenge.endDate, SETTLE_DAYS);
    await doc.ref.update({
      standings,
      ...(challenge.endDate < today && standings[0] ? { winnerTeamId: standings[0].teamId } : {}),
      finalized: settled,
      lastComputed: FieldValue.serverTimestamp(),
    });
    updated++;
  }
  return { challengesUpdated: updated };
}
