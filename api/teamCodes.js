/**
 * Team join codes.
 *
 * A team leader creates a short code; anyone signed in can join that team by
 * entering it. Joining runs here on the backend (Admin SDK) because Firestore
 * rules only let a team's leader edit its member list.
 *
 * Storage:
 *   teams/{teamId}.joinCode          the team's current code (members can read)
 *   teamJoinCodes/{CODE}             { teamId, createdBy, createdAt } lookup
 *                                    index; backend-only in firestore.rules
 */
import { randomInt } from 'node:crypto';

// No 0/O, 1/I/L: easy to read out loud and type on a phone.
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
export const MAX_TEAM_SIZE = 50;

const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

export class TeamCodeError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'TeamCodeError';
    this.status = status;
  }
}

export function generateJoinCode(pick = randomInt) {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[pick(CODE_ALPHABET.length)];
  return code;
}

/** "abc-def " → "ABCDEF"; null if it can't be a valid code. */
export function normalizeJoinCode(input) {
  if (typeof input !== 'string') return null;
  const code = input.toUpperCase().replace(/[\s-]/g, '');
  return CODE_PATTERN.test(code) ? code : null;
}

export function formatJoinCode(code) {
  return `${code.slice(0, 3)}-${code.slice(3)}`;
}

/** Fixed-window limiter, kept in memory (one Render instance). */
export class RateLimiter {
  constructor(limit, windowMs) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.hits = new Map();
  }

  /** Records an attempt; returns false when the key is over its limit. */
  hit(key, now = Date.now()) {
    const entry = this.hits.get(key);
    if (!entry || now - entry.start >= this.windowMs) {
      this.hits.set(key, { start: now, count: 1 });
      if (this.hits.size > 10_000) this.prune(now);
      return true;
    }
    entry.count += 1;
    return entry.count <= this.limit;
  }

  prune(now) {
    for (const [key, entry] of this.hits) {
      if (now - entry.start >= this.windowMs) this.hits.delete(key);
    }
  }
}

/**
 * Creates (or replaces) the join code of a team. Only the leader may do this.
 * Replacing a code stops the old one from working.
 */
export async function createJoinCode(db, FieldValue, uid, teamId, pick = randomInt) {
  if (typeof teamId !== 'string' || !teamId || teamId.includes('/')) {
    throw new TeamCodeError(400, 'Invalid team.');
  }
  const teamRef = db.collection('teams').doc(teamId);
  const codes = db.collection('teamJoinCodes');

  return db.runTransaction(async (tx) => {
    const teamSnap = await tx.get(teamRef);
    if (!teamSnap.exists) throw new TeamCodeError(404, 'Team not found.');
    const team = teamSnap.data();
    if (team.leaderId !== uid) {
      throw new TeamCodeError(403, 'Only the team leader can create a join code.');
    }

    let code = null;
    for (let attempt = 0; attempt < 5 && !code; attempt++) {
      const candidate = generateJoinCode(pick);
      const existing = await tx.get(codes.doc(candidate));
      if (!existing.exists) code = candidate;
    }
    if (!code) throw new TeamCodeError(503, 'Could not create a code. Try again.');

    if (team.joinCode) tx.delete(codes.doc(team.joinCode));
    tx.set(codes.doc(code), {
      teamId,
      createdBy: uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(teamRef, { joinCode: code, updatedAt: FieldValue.serverTimestamp() });
    return { code, formatted: formatJoinCode(code) };
  });
}

/** Adds the user to the team that owns the code. */
export async function joinTeamWithCode(db, FieldValue, uid, rawCode, maxTeamSize = MAX_TEAM_SIZE) {
  const code = normalizeJoinCode(rawCode);
  if (!code) {
    throw new TeamCodeError(400, `Join codes are ${CODE_LENGTH} letters and numbers, like ABC-234.`);
  }
  const userRef = db.collection('users').doc(uid);
  const codeRef = db.collection('teamJoinCodes').doc(code);

  return db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(codeRef);
    if (!codeSnap.exists) throw new TeamCodeError(404, 'No team uses that code. Check it with your team leader.');
    const { teamId } = codeSnap.data();

    const teamRef = db.collection('teams').doc(teamId);
    const [teamSnap, userSnap] = [await tx.get(teamRef), await tx.get(userRef)];
    const team = teamSnap.exists ? teamSnap.data() : null;
    // A replaced code's index doc is deleted, but double-check it is current.
    if (!team || team.isActive === false || team.joinCode !== code) {
      throw new TeamCodeError(404, 'No team uses that code. Check it with your team leader.');
    }
    if (!userSnap.exists) throw new TeamCodeError(404, 'Your profile was not found.');
    const user = userSnap.data();
    const members = Array.isArray(team.memberIds) ? team.memberIds : [];

    if (members.includes(uid)) {
      if (user.teamId !== teamId) tx.update(userRef, { teamId, updatedAt: FieldValue.serverTimestamp() });
      return { teamId, teamName: team.name, alreadyMember: true };
    }

    if (user.teamId) {
      // Ignore a stale teamId (team deleted, or the user was removed from it).
      const currentSnap = await tx.get(db.collection('teams').doc(user.teamId));
      const current = currentSnap.exists ? currentSnap.data() : null;
      if (current && Array.isArray(current.memberIds) && current.memberIds.includes(uid)) {
        throw new TeamCodeError(409, `You're already in ${current.name || 'a team'}. Leave it before joining another.`);
      }
    }

    if (members.length >= maxTeamSize) {
      throw new TeamCodeError(409, `This team is full (${maxTeamSize} members).`);
    }

    tx.update(teamRef, {
      memberIds: FieldValue.arrayUnion(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.update(userRef, {
      teamId,
      joinCode: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { teamId, teamName: team.name, alreadyMember: false };
  });
}
