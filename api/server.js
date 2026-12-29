import path from 'node:path';
import { createHash, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { initializeApp } from 'firebase-admin/app';
import { getAdminCredential } from './adminCredential.js';
import { RateLimiter, TeamCodeError, createJoinCode, joinTeamWithCode } from './teamCodes.js';
import { ChallengeError, createChallenge, joinChallengeWithCode, refreshChallenges } from './challenges.js';
import {
  CompanyError,
  createCompany,
  joinCompanyWithCode,
  leaveCompany,
  refreshCompanyLeaderboards,
  regenerateCompanyCode,
} from './companies.js';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { google } from 'googleapis';
import {
  isAccountNotLinkedError,
  HEALTH_SCOPES,
  HEALTH_API_VERSION,
  fetchDailyActivity,
  hasRequiredScopes,
  addDays,
} from './googleHealth.js';
import { refreshHistory } from './history.js';
import { METRICS as RANK_METRICS, buildRanks, loadSnapshot } from './ranks.js';
import express from 'express';
import cors from 'cors';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });

/** Comma-separated `FRONTEND_URL` values (e.g. prod + http://localhost:5173). */
function parseFrontendUrls() {
  const raw = process.env.FRONTEND_URL || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getDefaultFrontendUrl() {
  const list = parseFrontendUrls();
  return list[0] || 'http://localhost:5173';
}

/**
 * After Google Health OAuth, redirect only to allowed origins (no open redirects).
 * Allows localhost / 127.0.0.1 and any origin listed in FRONTEND_URL.
 */
function isAllowedReturnOrigin(returnOrigin) {
  if (!returnOrigin || typeof returnOrigin !== 'string') return false;
  let u;
  try {
    u = new URL(returnOrigin);
  } catch {
    return false;
  }
  if (u.pathname && u.pathname !== '/') return false;
  const h = u.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return true;
  for (const o of parseFrontendUrls()) {
    try {
      if (new URL(o).origin === u.origin) return true;
    } catch {
      /* ignore */
    }
  }
  return false;
}

function resolveFrontendRedirect(returnOrigin) {
  const fallback = getDefaultFrontendUrl().replace(/\/$/, '');
  if (!returnOrigin || typeof returnOrigin !== 'string') return fallback;
  const normalized = returnOrigin.replace(/\/$/, '');
  if (!isAllowedReturnOrigin(normalized)) return fallback;
  return normalized;
}

function getCorsOriginOption() {
  const list = parseFrontendUrls();
  if (list.length === 0) return '*';
  if (list.length === 1) return list[0];
  return list;
}

// ---------------------------------------------------------------------------
// Firebase Admin SDK — bypasses Firestore security rules entirely
// ---------------------------------------------------------------------------
initializeApp({
  credential: getAdminCredential(),
});

const db = getFirestore();
const adminAuth = getAuth();

// ---------------------------------------------------------------------------
// Express
// ---------------------------------------------------------------------------
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: getCorsOriginOption() }));
app.use(express.json());

// ---------------------------------------------------------------------------
// Google OAuth2 helpers
// ---------------------------------------------------------------------------
function createOAuth2Client(refreshToken = null) {
  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI, // e.g. https://your-app.onrender.com/api/auth/google/callback
  );
  if (refreshToken) {
    client.setCredentials({ refresh_token: refreshToken });
  }
  return client;
}

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------

// For cron-job.org endpoints — shared API key in Authorization header
// Compared in constant time so response timing can't leak the key.
function verifyApiKey(req, res, next) {
  const secret = process.env.API_SECRET_KEY;
  const header = req.headers.authorization || '';
  if (!secret || !safeEqual(header, `Bearer ${secret}`)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

function safeEqual(a, b) {
  // Hash first so both buffers have equal length (timingSafeEqual requires it).
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

// For user-facing endpoints — Firebase ID token
async function verifyFirebaseToken(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(header.split('Bearer ')[1]);
    req.uid = decoded.uid;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// ---------------------------------------------------------------------------
// Health check — also used as a keep-alive ping by UptimeRobot / cron-job.org
// ---------------------------------------------------------------------------
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Google Health OAuth flow
// (Firestore fields keep their historical `googleFit*` names; `googleHealthApi`
// marks tokens granted for the Google Health API rather than old Google Fit.)
// ---------------------------------------------------------------------------

/**
 * Step 1 — Frontend redirects the user here to start the OAuth consent flow.
 * Query params: userId (Firebase UID of the logged-in user)
 */
app.get('/api/auth/google', (req, res) => {
  const { userId, returnOrigin } = req.query;
  if (!userId) return res.status(400).json({ error: 'userId is required' });

  const originStr =
    typeof returnOrigin === 'string' ? returnOrigin.replace(/\/$/, '') : '';
  if (originStr && !isAllowedReturnOrigin(originStr)) {
    return res.status(400).json({ error: 'Invalid returnOrigin' });
  }

  // Encode userId (and optional returnOrigin) into state for post-callback redirect
  const state = Buffer.from(
    JSON.stringify({
      userId,
      ts: Date.now(),
      ...(originStr ? { returnOrigin: originStr } : {}),
    }),
  ).toString('base64');

  const authUrl = createOAuth2Client().generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent', // Forces Google to return a refresh_token every time
    scope: HEALTH_SCOPES,
    state,
  });

  res.redirect(authUrl);
});

/**
 * Step 2 — Google redirects back here after the user grants (or denies) access.
 * Exchanges the auth code for tokens and stores them in Firestore.
 * Then redirects the user back to the frontend.
 */
app.get('/api/auth/google/callback', async (req, res) => {
  const fallbackFront = getDefaultFrontendUrl().replace(/\/$/, '');
  const { code, state, error } = req.query;

  const frontendFromState = () => {
    if (!state || typeof state !== 'string') return fallbackFront;
    try {
      const parsed = JSON.parse(Buffer.from(state, 'base64').toString());
      return resolveFrontendRedirect(parsed.returnOrigin);
    } catch {
      return fallbackFront;
    }
  };

  if (error) {
    console.error('OAuth denied:', error);
    const fu = frontendFromState();
    return res.redirect(`${fu}/profile?googleFit=error`);
  }

  let userId;
  let returnOrigin;
  try {
    const parsed = JSON.parse(Buffer.from(state, 'base64').toString());
    userId = parsed.userId;
    returnOrigin = parsed.returnOrigin;
  } catch {
    return res.redirect(`${fallbackFront}/profile?googleFit=error`);
  }

  const frontendUrl = resolveFrontendRedirect(returnOrigin);

  try {
    const client = createOAuth2Client();
    const { tokens } = await client.getToken(code);

    if (!tokens.refresh_token) {
      // Can happen if the user already authorized without 'prompt: consent'.
      // The initiation URL uses prompt:'consent' to prevent this.
      console.error('No refresh_token received for user', userId);
      return res.redirect(
        `${frontendUrl}/profile?googleFit=error&reason=no_refresh_token`,
      );
    }

    // Google's consent screen lets people untick individual permissions.
    if (!hasRequiredScopes(tokens.scope)) {
      console.error('Required Google Health scope not granted for user', userId);
      return res.redirect(
        `${frontendUrl}/profile?googleFit=error&reason=scope_denied`,
      );
    }

    await db.collection('users').doc(userId).update({
      googleFitConnected: true,
      googleFitRefreshToken: tokens.refresh_token,
      googleHealthApi: HEALTH_API_VERSION,
      googleFitLastSync: null,
      updatedAt: FieldValue.serverTimestamp(),
    });

    // It may be a different Google account this time: start history afresh.
    await db.collection('activityHistory').doc(userId).delete();

    console.log(`Google Health connected for user ${userId}`);

    // Pull the last week straight away so the dashboard isn't empty.
    try {
      await syncUserActivity({ uid: userId, googleFitRefreshToken: tokens.refresh_token, googleHealthApi: HEALTH_API_VERSION });
    } catch (err) {
      console.error(`Initial sync failed for ${userId}:`, err.message);
      if (err.code === 'HEALTH_SETUP_REQUIRED') {
        return res.redirect(`${frontendUrl}/profile?googleFit=setup_required`);
      }
    }

    return res.redirect(`${frontendUrl}/profile?googleFit=connected`);
  } catch (err) {
    console.error('Error exchanging OAuth code:', err);
    return res.redirect(`${frontendUrl}/profile?googleFit=error`);
  }
});

/**
 * Disconnect — removes stored tokens and marks the user as disconnected.
 * Authenticated via Firebase ID token so only the owner can disconnect.
 */
app.delete('/api/auth/google/disconnect', verifyFirebaseToken, async (req, res) => {
  try {
    const snap = await db.collection('users').doc(req.uid).get();
    const refreshToken = snap.data()?.googleFitRefreshToken;
    if (refreshToken) {
      // Best effort: also revoke the grant on Google's side.
      await createOAuth2Client().revokeToken(refreshToken).catch(() => {});
    }
    await db.collection('users').doc(req.uid).update({
      googleFitConnected: false,
      googleFitRefreshToken: FieldValue.delete(),
      googleHealthApi: FieldValue.delete(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    await db.collection('activityHistory').doc(req.uid).delete();
    res.json({ success: true });
  } catch (err) {
    console.error('Disconnect error:', err);
    res.status(500).json({ error: 'Failed to disconnect' });
  }
});

// ---------------------------------------------------------------------------
// Sync endpoints
// ---------------------------------------------------------------------------

/**
 * Sync a single user's data — called by the frontend "Sync Now" button.
 * Authenticated via Firebase ID token.
 */
app.post('/api/sync-google-fit/me', verifyFirebaseToken, async (req, res) => {
  try {
    const snap = await db.collection('users').doc(req.uid).get();
    if (!snap.exists) return res.status(404).json({ error: 'User not found' });

    const user = { uid: req.uid, ...snap.data() };
    if (!user.googleFitConnected || !user.googleFitRefreshToken) {
      return res.status(400).json({ error: 'Google Health not connected' });
    }

    const result = await syncUserActivity(user);
    res.json({ success: true, message: 'Sync complete', daysSynced: result.daysSynced });
  } catch (err) {
    if (err.code === 'RECONNECT_REQUIRED') {
      return res.status(409).json({ error: err.message, reconnectRequired: true });
    }
    if (err.code === 'HEALTH_SETUP_REQUIRED') {
      return res.status(409).json({ error: err.message, setupRequired: true });
    }
    console.error('User sync error:', err);
    res.status(500).json({ error: 'Sync failed' });
  }
});

// Reading a year from Google is slow, so repeat views use the stored copy.
const HISTORY_FRESH_MS = 10 * 60 * 1000;
const historyLimiter = new RateLimiter(10, 10 * 60 * 1000);

/**
 * The caller's daily activity for about the last 13 months, for the steps
 * history page. Display only: see history.js. Body: { refresh?: boolean }
 */
app.post('/api/activity-history/me', verifyFirebaseToken, async (req, res) => {
  try {
    const user = (await db.collection('users').doc(req.uid).get()).data();
    if (!user?.googleFitConnected || !user.googleFitRefreshToken) {
      return res.status(400).json({ error: 'Google Health not connected' });
    }
    const ref = db.collection('activityHistory').doc(req.uid);
    const stored = (await ref.get()).data() ?? null;
    const fresh = stored?.complete && Date.now() - stored.refreshedAt < HISTORY_FRESH_MS;
    if (fresh && req.body?.refresh !== true) return res.json(stored);
    if (!historyLimiter.hit(req.uid)) {
      if (stored) return res.json(stored);
      return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    }

    const auth = createOAuth2Client(user.googleFitRefreshToken);
    let history;
    try {
      const today = new Date().toISOString().slice(0, 10);
      history = await refreshHistory((opts) => auth.request(opts), stored, today);
    } catch (err) {
      await rethrowHealthError(req.uid, err);
    }
    const result = { ...history, refreshedAt: Date.now() };
    await ref.set(result);
    res.json(result);
  } catch (err) {
    if (err.code === 'RECONNECT_REQUIRED') {
      return res.status(409).json({ error: err.message, reconnectRequired: true });
    }
    if (err.code === 'HEALTH_SETUP_REQUIRED') {
      return res.status(409).json({ error: err.message, setupRequired: true });
    }
    console.error('History error:', err.message);
    res.status(502).json({ error: 'Could not read your history from Google Health. Try again later.' });
  }
});

/**
 * Sync all connected users — called daily by cron-job.org.
 * Authenticated via API secret key.
 */
app.post('/api/sync-google-fit', verifyApiKey, async (req, res) => {
  try {
    const snapshot = await db.collection('users')
      .where('googleFitConnected', '==', true)
      .get();

    if (snapshot.empty) {
      return res.json({ message: 'No connected users', syncedUsers: 0 });
    }

    const results = [];
    for (const docSnap of snapshot.docs) {
      const user = { uid: docSnap.id, ...docSnap.data() };
      try {
        await syncUserActivity(user);
        results.push({ userId: user.uid, status: 'success' });
      } catch (err) {
        console.error(`Sync failed for ${user.uid}:`, err.message);
        results.push({ userId: user.uid, status: 'error', error: err.message });
      }
    }

    // Fresh activity → rescore battles and company boards (after replying,
    // so cron-job.org doesn't time out).
    res.on('finish', () => scheduleCompetitionRefresh(0));
    res.json({
      message: 'Bulk sync complete',
      syncedUsers: results.filter(r => r.status === 'success').length,
      results,
    });
  } catch (err) {
    console.error('Bulk sync error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Update monthly leaderboards — called daily at 00:05 UTC by cron-job.org.
 * Authenticated via API secret key.
 */
app.post('/api/update-leaderboards', verifyApiKey, async (req, res) => {
  try {
    const now = new Date();
    const month = now.toLocaleString('default', { month: 'long' });
    const year = now.getFullYear();
    const result = await performLeaderboardUpdate(month, year);
    const today = now.toISOString().slice(0, 10);
    const challenges = await refreshChallenges(db, FieldValue, today);
    const companies = await refreshCompanyLeaderboards(db, FieldValue, now);
    res.json({ ...result, ...challenges, ...companies });
  } catch (err) {
    console.error('Leaderboard update error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ---------------------------------------------------------------------------
// Core logic
// ---------------------------------------------------------------------------

class ReconnectRequiredError extends Error {
  constructor(message) {
    super(message);
    this.code = 'RECONNECT_REQUIRED';
  }
}

/**
 * Access was granted, but the Google account has no Google Health profile.
 * The connection is kept: syncing works once the user finishes setup.
 */
class HealthSetupRequiredError extends Error {
  constructor() {
    super(
      'Google Health is not set up on your Google account yet. Open the Google Health app, ' +
        'sign in with the same account and finish setup, then tap Sync now.',
    );
    this.code = 'HEALTH_SETUP_REQUIRED';
  }
}

/** Mark the user disconnected so the UI shows "Connect" again. */
async function markDisconnected(uid, reason) {
  await db.collection('users').doc(uid).update({
    googleFitConnected: false,
    googleFitRefreshToken: FieldValue.delete(),
    googleHealthApi: FieldValue.delete(),
    googleFitDisconnectReason: reason,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/** Turns a Google API failure into one the user can act on. Always throws. */
async function rethrowHealthError(uid, err) {
  if (isAccountNotLinkedError(err)) throw new HealthSetupRequiredError();
  const status = err.response?.status;
  const oauthError = err.response?.data?.error;
  if (oauthError === 'invalid_client' || oauthError === 'unauthorized_client') {
    // Our GOOGLE_CLIENT_ID / SECRET are wrong — not the user's fault.
    throw new Error(`Google OAuth client misconfigured (${oauthError})`);
  }
  if (oauthError === 'invalid_grant' || status === 401 || status === 403) {
    // Revoked access, expired grant, or missing scope — user must reconnect.
    await markDisconnected(uid, 'access_revoked');
    throw new ReconnectRequiredError('Google Health access was revoked. Please reconnect.');
  }
  throw err;
}

/**
 * Pull the last 7 days of device-measured activity from the Google Health API
 * and upsert one dailyActivityLogs doc per day. Manual entries are excluded
 * (see googleHealth.js).
 */
async function syncUserActivity(user) {
  // Tokens from the old Google Fit flow don't carry Health API scopes.
  if (user.googleHealthApi !== HEALTH_API_VERSION) {
    await markDisconnected(user.uid, 'google_fit_retired');
    throw new ReconnectRequiredError(
      'Google Fit has been replaced by Google Health. Please reconnect.',
    );
  }

  const auth = createOAuth2Client(user.googleFitRefreshToken);
  const request = (opts) => auth.request(opts);

  // Civil dates in the user's own time zone. Start 6 days before today (UTC)
  // and end two days after, so users ahead of UTC still get "today".
  const todayUtc = new Date().toISOString().slice(0, 10);
  const startDate = addDays(todayUtc, -6);
  const endDate = addDays(todayUtc, 2);

  let days;
  try {
    days = await fetchDailyActivity(request, startDate, endDate);
  } catch (err) {
    await rethrowHealthError(user.uid, err);
  }

  const batch = db.batch();
  for (const day of days) {
    const logId = `${user.uid}_${day.date}`;
    batch.set(
      db.collection('dailyActivityLogs').doc(logId),
      {
        id: logId,
        userId: user.uid,
        date: day.date,
        steps: day.steps,
        calories: day.calories,
        distanceMeters: day.distanceMeters,
        source: 'google_health',
        syncedAt: FieldValue.serverTimestamp(),
        lastUpdated: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }
  batch.update(db.collection('users').doc(user.uid), {
    googleFitLastSync: FieldValue.serverTimestamp(),
    googleFitDisconnectReason: FieldValue.delete(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  await batch.commit();

  return { daysSynced: days.length };
}

async function performLeaderboardUpdate(month, year) {
  const teamsSnap = await db.collection('teams')
    .where('isActive', '==', true)
    .get();

  if (teamsSnap.empty) {
    return { message: 'No active teams', teamsCount: 0, month, year };
  }

  const teamEntries = [];
  for (const teamDoc of teamsSnap.docs) {
    const team = { id: teamDoc.id, ...teamDoc.data() };
    const entry = await calculateTeamStats(team, month, year);
    if (entry) teamEntries.push(entry);
  }

  teamEntries.sort((a, b) => b.totalSteps - a.totalSteps);

  const leaderboardId = `${year}-${month}`;
  await db.collection('monthlyLeaderboards').doc(leaderboardId).set(
    {
      id: leaderboardId,
      month,
      year,
      teams: teamEntries,
      lastUpdated: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );

  return { message: 'Leaderboard updated', teamsCount: teamEntries.length, month, year };
}

async function calculateTeamStats(team, month, year) {
  const monthIndex = new Date(`${month} 1, ${year}`).getMonth();
  const startDate = new Date(year, monthIndex, 1).toISOString().split('T')[0];
  const endDate = new Date(year, monthIndex + 1, 0).toISOString().split('T')[0];

  const memberStats = [];
  let totalSteps = 0;
  let totalCalories = 0;

  for (const memberId of team.memberIds || []) {
    try {
      const userDoc = await db.collection('users').doc(memberId).get();
      if (!userDoc.exists) continue;
      const user = userDoc.data();

      const activitySnap = await db.collection('dailyActivityLogs')
        .where('userId', '==', memberId)
        .where('date', '>=', startDate)
        .where('date', '<=', endDate)
        .get();

      let memberSteps = 0;
      let memberCalories = 0;
      activitySnap.docs.forEach(d => {
        memberSteps += d.data().steps || 0;
        memberCalories += d.data().calories || 0;
      });

      memberStats.push({
        userId: memberId,
        displayName: user.displayName || user.email,
        steps: memberSteps,
        calories: memberCalories,
      });
      totalSteps += memberSteps;
      totalCalories += memberCalories;
    } catch (err) {
      console.error(`Stats error for member ${memberId}:`, err.message);
    }
  }

  memberStats.sort((a, b) => b.steps - a.steps);

  return {
    teamId: team.id,
    teamName: team.name,
    totalSteps,
    totalCalories,
    memberCount: team.memberIds?.length || 0,
    members: memberStats,
  };
}

// ---------------------------------------------------------------------------
// Team join codes (see teamCodes.js)
// ---------------------------------------------------------------------------

// 10 join attempts per user per 10 minutes stops anyone guessing codes.
const joinLimiter = new RateLimiter(10, 10 * 60 * 1000);

function sendTeamCodeError(res, err, label) {
  if (err instanceof TeamCodeError) return res.status(err.status).json({ error: err.message });
  console.error(`${label}:`, err);
  return res.status(500).json({ error: 'Something went wrong. Try again.' });
}

/** Join the team that owns a code. Body: { code } */
app.post('/api/teams/join', verifyFirebaseToken, async (req, res) => {
  if (!joinLimiter.hit(req.uid)) {
    return res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
  }
  try {
    const result = await joinTeamWithCode(db, FieldValue, req.uid, req.body?.code);
    res.json(result);
  } catch (err) {
    sendTeamCodeError(res, err, 'Team join error');
  }
});

/** Create or replace a team's join code (leader only). */
app.post('/api/teams/:teamId/join-code', verifyFirebaseToken, async (req, res) => {
  try {
    const result = await createJoinCode(db, FieldValue, req.uid, req.params.teamId);
    res.json(result);
  } catch (err) {
    sendTeamCodeError(res, err, 'Join code error');
  }
});

// ---------------------------------------------------------------------------
// Team battles (see challenges.js) and corporate hub (see companies.js)
// ---------------------------------------------------------------------------

const todayUtc = () => new Date().toISOString().slice(0, 10);

/** Rescore battles and company boards soon, coalescing bursts of calls. */
let refreshTimer = null;
function scheduleCompetitionRefresh(delayMs = 30_000) {
  if (refreshTimer) return;
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    try {
      await refreshChallenges(db, FieldValue, todayUtc());
      await refreshCompanyLeaderboards(db, FieldValue, new Date());
    } catch (err) {
      console.error('Competition refresh failed:', err);
    }
  }, delayMs);
}

function sendKnownError(res, err, label) {
  if (err instanceof ChallengeError || err instanceof CompanyError || err instanceof TeamCodeError) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(`${label}:`, err);
  return res.status(500).json({ error: 'Something went wrong. Try again.' });
}

function limited(req, res) {
  if (joinLimiter.hit(req.uid)) return false;
  res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
  return true;
}

// One read of everyone's month serves all callers for a while. It costs a read
// per person per day of the month, so store it on a schedule if usage grows.
const RANKS_FRESH_MS = 10 * 60 * 1000;
let ranksCache = null;

/** The caller's place among everyone, in their team and at work. Body: { metric? } */
app.post('/api/ranks/me', verifyFirebaseToken, async (req, res) => {
  try {
    const metric = req.body?.metric ?? 'steps';
    if (!RANK_METRICS.includes(metric)) return res.status(400).json({ error: 'Unknown metric' });
    if (!ranksCache || Date.now() - ranksCache.at > RANKS_FRESH_MS) {
      const entry = { at: Date.now(), snapshot: loadSnapshot(db) };
      ranksCache = entry;
      entry.snapshot.catch(() => {
        if (ranksCache === entry) ranksCache = null;
      });
    }
    const { at, snapshot } = ranksCache;
    const data = await snapshot;
    res.json({ month: data.month, updatedAt: at, metric, ...buildRanks(req.uid, data, metric) });
  } catch (err) {
    sendKnownError(res, err, 'Ranks error');
  }
});

/** Start a battle for the caller's team. Body: { name, metric, startDate, endDate } */
app.post('/api/challenges', verifyFirebaseToken, async (req, res) => {
  try {
    const result = await createChallenge(db, FieldValue, req.uid, req.body, todayUtc());
    scheduleCompetitionRefresh(5_000);
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Create challenge error');
  }
});

/** Bring the caller's team into a battle. Body: { code } */
app.post('/api/challenges/join', verifyFirebaseToken, async (req, res) => {
  if (limited(req, res)) return;
  try {
    const result = await joinChallengeWithCode(db, FieldValue, req.uid, req.body?.code, todayUtc());
    scheduleCompetitionRefresh(5_000);
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Join challenge error');
  }
});

/** Set up a company with the caller as admin. Body: { name, department? } */
app.post('/api/companies', verifyFirebaseToken, async (req, res) => {
  try {
    const result = await createCompany(db, FieldValue, req.uid, req.body);
    scheduleCompetitionRefresh(5_000);
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Create company error');
  }
});

/** Join a company. Body: { code, department? } */
app.post('/api/companies/join', verifyFirebaseToken, async (req, res) => {
  if (limited(req, res)) return;
  try {
    const result = await joinCompanyWithCode(db, FieldValue, req.uid, req.body?.code, req.body?.department);
    scheduleCompetitionRefresh(5_000);
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Join company error');
  }
});

/** Leave the caller's company. */
app.post('/api/companies/leave', verifyFirebaseToken, async (req, res) => {
  try {
    const result = await leaveCompany(db, FieldValue, req.uid);
    scheduleCompetitionRefresh();
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Leave company error');
  }
});

/** Replace the company code (admins only). */
app.post('/api/companies/:companyId/join-code', verifyFirebaseToken, async (req, res) => {
  try {
    const result = await regenerateCompanyCode(db, FieldValue, req.uid, req.params.companyId);
    res.json(result);
  } catch (err) {
    sendKnownError(res, err, 'Company code error');
  }
});

// ---------------------------------------------------------------------------
app.listen(PORT, () => {
  console.log(`FitSpark API running on port ${PORT}`);
});
