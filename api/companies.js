/**
 * Corporate hub.
 *
 * Anyone can set up their company and becomes its admin; colleagues join with
 * the company code. Every employee's steps, distance and calories for the
 * month are ranked on the company leaderboard, departments are ranked by their
 * total, and companies are ranked against each other by average steps per
 * employee (so a small company can beat a big one).
 *
 * Storage (all writes via the Admin SDK; see firestore.rules):
 *   companies/{id}                          name, adminIds, memberIds, joinCode
 *   companies/{id}/leaderboards/{YYYY-MM}   members[], departments[], totals
 *   companyJoinCodes/{CODE}                 { companyId } lookup, backend-only
 *   corporateLeaderboards/{YYYY-MM}         companies ranked, any signed-in user
 *   users/{uid}.companyId, .department      set here; department also by the user
 */
import { randomInt } from 'node:crypto';
import { formatJoinCode, generateJoinCode, normalizeJoinCode, CODE_LENGTH } from './teamCodes.js';

export const COMPANY_NAME_MAX = 60;
export const DEPARTMENT_MAX = 40;
export const MAX_COMPANY_SIZE = 5000;
/** Members stored on a leaderboard doc (keeps it well under 1 MB). */
export const LEADERBOARD_MEMBERS_MAX = 500;
export const SETTLE_DAYS = 3;

export class CompanyError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'CompanyError';
    this.status = status;
  }
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/\s+/g, ' ').slice(0, max);
}

export function cleanDepartment(value) {
  return cleanText(value, DEPARTMENT_MAX);
}

/** "2026-12" for a Date (UTC). */
export function monthId(date) {
  return date.toISOString().slice(0, 7);
}

/** First and last day ("YYYY-MM-DD") of a "YYYY-MM" month. */
export function monthRange(id) {
  const [y, m] = id.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${id}-01`, end: `${id}-${String(last).padStart(2, '0')}` };
}

export function previousMonthId(id) {
  const [y, m] = id.split('-').map(Number);
  return monthId(new Date(Date.UTC(y, m - 2, 1)));
}

/** Throws if the user is really in a company (a stale companyId is ignored). */
async function assertNoCompany(tx, db, uid, user) {
  if (!user.companyId) return;
  const snap = await tx.get(db.collection('companies').doc(user.companyId));
  const company = snap.exists ? snap.data() : null;
  if (company && Array.isArray(company.memberIds) && company.memberIds.includes(uid)) {
    throw new CompanyError(409, `You're already in ${company.name || 'a company'}. Leave it first.`);
  }
}

async function freshCode(tx, db, pick) {
  const codes = db.collection('companyJoinCodes');
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = generateJoinCode(pick);
    const existing = await tx.get(codes.doc(candidate));
    if (!existing.exists) return candidate;
  }
  throw new CompanyError(503, 'Could not create a code. Try again.');
}

/** Sets up a company with the caller as admin. */
export async function createCompany(db, FieldValue, uid, input, pick = randomInt) {
  const name = cleanText(input?.name, COMPANY_NAME_MAX + 1);
  if (name.length < 2) throw new CompanyError(400, 'Enter your company name.');
  if (name.length > COMPANY_NAME_MAX) {
    throw new CompanyError(400, `Keep the name under ${COMPANY_NAME_MAX} characters.`);
  }
  const department = cleanDepartment(input?.department);
  const userRef = db.collection('users').doc(uid);
  const companyRef = db.collection('companies').doc();

  return db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    if (!userSnap.exists) throw new CompanyError(404, 'Your profile was not found.');
    await assertNoCompany(tx, db, uid, userSnap.data());
    const code = await freshCode(tx, db, pick);

    tx.set(companyRef, {
      name,
      adminIds: [uid],
      memberIds: [uid],
      joinCode: code,
      isActive: true,
      createdBy: uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.set(db.collection('companyJoinCodes').doc(code), {
      companyId: companyRef.id,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(userRef, {
      companyId: companyRef.id,
      ...(department ? { department } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { companyId: companyRef.id, name, code, formatted: formatJoinCode(code) };
  });
}

/** Adds the caller to the company that owns the code. */
export async function joinCompanyWithCode(db, FieldValue, uid, rawCode, department, maxSize = MAX_COMPANY_SIZE) {
  const code = normalizeJoinCode(rawCode);
  if (!code) {
    throw new CompanyError(400, `Company codes are ${CODE_LENGTH} letters and numbers, like ABC-234.`);
  }
  const dept = cleanDepartment(department);
  const userRef = db.collection('users').doc(uid);

  return db.runTransaction(async (tx) => {
    const codeSnap = await tx.get(db.collection('companyJoinCodes').doc(code));
    if (!codeSnap.exists) throw new CompanyError(404, 'No company uses that code. Check it with your HR or wellness lead.');
    const companyRef = db.collection('companies').doc(codeSnap.data().companyId);
    const [companySnap, userSnap] = [await tx.get(companyRef), await tx.get(userRef)];
    const company = companySnap.exists ? companySnap.data() : null;
    if (!company || company.isActive === false || company.joinCode !== code) {
      throw new CompanyError(404, 'No company uses that code. Check it with your HR or wellness lead.');
    }
    if (!userSnap.exists) throw new CompanyError(404, 'Your profile was not found.');
    const members = Array.isArray(company.memberIds) ? company.memberIds : [];

    if (members.includes(uid)) {
      tx.update(userRef, {
        companyId: companyRef.id,
        ...(dept ? { department: dept } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
      return { companyId: companyRef.id, name: company.name, alreadyMember: true };
    }
    await assertNoCompany(tx, db, uid, userSnap.data());
    if (members.length >= maxSize) throw new CompanyError(409, 'This company is full.');

    tx.update(companyRef, {
      memberIds: FieldValue.arrayUnion(uid),
      updatedAt: FieldValue.serverTimestamp(),
    });
    tx.update(userRef, {
      companyId: companyRef.id,
      ...(dept ? { department: dept } : {}),
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { companyId: companyRef.id, name: company.name, alreadyMember: false };
  });
}

/**
 * Removes the caller from their company. If they were the last admin, the
 * longest-standing remaining member becomes admin; if nobody is left, the
 * company closes and its code stops working.
 */
export async function leaveCompany(db, FieldValue, uid) {
  const userRef = db.collection('users').doc(uid);
  return db.runTransaction(async (tx) => {
    const userSnap = await tx.get(userRef);
    const companyId = userSnap.exists ? userSnap.data().companyId : null;
    if (!companyId) throw new CompanyError(409, "You're not in a company.");
    const companyRef = db.collection('companies').doc(companyId);
    const companySnap = await tx.get(companyRef);
    const company = companySnap.exists ? companySnap.data() : null;

    const members = (company?.memberIds ?? []).filter((id) => id !== uid);
    let admins = (company?.adminIds ?? []).filter((id) => id !== uid);
    if (company) {
      if (members.length === 0) {
        tx.update(companyRef, {
          memberIds: [],
          adminIds: [],
          isActive: false,
          joinCode: FieldValue.delete(),
          updatedAt: FieldValue.serverTimestamp(),
        });
        if (company.joinCode) tx.delete(db.collection('companyJoinCodes').doc(company.joinCode));
      } else {
        if (admins.length === 0) admins = [members[0]];
        tx.update(companyRef, {
          memberIds: members,
          adminIds: admins,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }
    tx.update(userRef, { companyId: FieldValue.delete(), updatedAt: FieldValue.serverTimestamp() });
    return { left: companyId };
  });
}

/** Replaces the company code (admins only); the old code stops working. */
export async function regenerateCompanyCode(db, FieldValue, uid, companyId, pick = randomInt) {
  if (typeof companyId !== 'string' || !companyId || companyId.includes('/')) {
    throw new CompanyError(400, 'Invalid company.');
  }
  const companyRef = db.collection('companies').doc(companyId);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(companyRef);
    const company = snap.exists ? snap.data() : null;
    if (!company || company.isActive === false) throw new CompanyError(404, 'Company not found.');
    if (!(company.adminIds ?? []).includes(uid)) {
      throw new CompanyError(403, 'Only a company admin can change the code.');
    }
    const code = await freshCode(tx, db, pick);
    if (company.joinCode) tx.delete(db.collection('companyJoinCodes').doc(company.joinCode));
    tx.set(db.collection('companyJoinCodes').doc(code), {
      companyId,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(companyRef, { joinCode: code, updatedAt: FieldValue.serverTimestamp() });
    return { code, formatted: formatJoinCode(code) };
  });
}

/**
 * Builds one month's leaderboard for a company.
 *   loadUser(uid)                     → { displayName, email, department } | null
 *   sumsForUser(uid, start, end)      → { steps, distanceMeters, calories }
 */
export async function computeCompanyLeaderboard(company, range, { loadUser, sumsForUser }) {
  const members = [];
  for (const uid of company.memberIds ?? []) {
    const user = await loadUser(uid);
    if (!user) continue;
    const sums = await sumsForUser(uid, range.start, range.end);
    members.push({
      userId: uid,
      displayName: user.displayName || (user.email ? String(user.email).split('@')[0] : 'Colleague'),
      department: cleanDepartment(user.department) || null,
      steps: Math.round(sums.steps || 0),
      distanceMeters: Math.round(sums.distanceMeters || 0),
      calories: Math.round(sums.calories || 0),
    });
  }
  members.sort((a, b) => b.steps - a.steps || a.displayName.localeCompare(b.displayName));

  const byDept = new Map();
  for (const m of members) {
    if (!m.department) continue;
    const key = m.department.toLowerCase();
    const d = byDept.get(key) ?? { name: m.department, steps: 0, memberCount: 0 };
    d.steps += m.steps;
    d.memberCount += 1;
    byDept.set(key, d);
  }
  const departments = [...byDept.values()]
    .map((d) => ({ ...d, avgSteps: Math.round(d.steps / d.memberCount) }))
    .sort((a, b) => b.avgSteps - a.avgSteps);

  const totalSteps = members.reduce((n, m) => n + m.steps, 0);
  const activeMembers = members.filter((m) => m.steps > 0).length;
  return {
    members: members.slice(0, LEADERBOARD_MEMBERS_MAX),
    departments,
    totalSteps,
    memberCount: members.length,
    activeMembers,
    avgSteps: members.length ? Math.round(totalSteps / members.length) : 0,
  };
}

/** Rebuilds this month's company and corporate leaderboards (and last month's, while it settles). */
export async function refreshCompanyLeaderboards(db, FieldValue, now = new Date()) {
  const current = monthId(now);
  const months = [current];
  if (now.getUTCDate() <= SETTLE_DAYS) months.push(previousMonthId(current));

  const companies = await db.collection('companies').where('isActive', '==', true).get();
  const userCache = new Map();
  const loadUser = async (uid) => {
    if (!userCache.has(uid)) {
      const u = await db.collection('users').doc(uid).get();
      userCache.set(uid, u.exists ? u.data() : null);
    }
    return userCache.get(uid);
  };
  const sumsForUser = async (uid, start, end) => {
    const logs = await db.collection('dailyActivityLogs')
      .where('userId', '==', uid)
      .where('date', '>=', start)
      .where('date', '<=', end)
      .get();
    const sums = { steps: 0, distanceMeters: 0, calories: 0 };
    for (const d of logs.docs) {
      const data = d.data();
      sums.steps += Number(data.steps) || 0;
      sums.distanceMeters += Number(data.distanceMeters) || 0;
      sums.calories += Number(data.calories) || 0;
    }
    return sums;
  };

  for (const month of months) {
    const range = monthRange(month);
    const ranking = [];
    for (const doc of companies.docs) {
      const company = doc.data();
      const board = await computeCompanyLeaderboard(company, range, { loadUser, sumsForUser });
      await doc.ref.collection('leaderboards').doc(month).set({
        month,
        ...board,
        lastUpdated: FieldValue.serverTimestamp(),
      });
      ranking.push({
        companyId: doc.id,
        name: company.name,
        memberCount: board.memberCount,
        totalSteps: board.totalSteps,
        avgSteps: board.avgSteps,
      });
    }
    ranking.sort((a, b) => b.avgSteps - a.avgSteps || b.totalSteps - a.totalSteps);
    await db.collection('corporateLeaderboards').doc(month).set({
      month,
      companies: ranking,
      lastUpdated: FieldValue.serverTimestamp(),
    });
  }
  return { companiesUpdated: companies.size, months };
}
