# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**FitSpark** is a fitness tracking and social competition platform. Activity (steps, calories, distance) is synced from users' phones/wearables via the Google Health API — never typed in — and users join teams and earn points on monthly leaderboards. Scheduled cron jobs aggregate activity data into pre-computed leaderboard documents that the frontend reads directly.

---

## Tech Stack

- **Monorepo**: Turborepo + pnpm workspaces
- **Frontend**: React 19, TypeScript, Vite, TailwindCSS, Radix UI, Framer Motion, Recharts, React Hook Form + Zod, TanStack Query, React Router v6
- **Backend**: Firebase (Auth, Firestore, Hosting), Express server on Render (`api/`)
- **Shared types**: `packages/shared` — Zod schemas + TypeScript types exported to the frontend
- **Database seeding**: `packages/seeding/scripts/seed-firestore.js` (Firebase Admin SDK; credentials per `packages/seeding/.env.example`, shared setup in `scripts/admin.js`)

---

## Commands

All root commands use `pnpm` and route through Turborepo.

```bash
# Development
pnpm dev                    # Start Vite dev server (localhost:5173)
pnpm build                  # Production build
pnpm build:staging          # Staging build (uses .env.staging)
pnpm lint                   # ESLint across all packages
pnpm typecheck              # TypeScript check across all packages

# Testing
pnpm --filter @fitspark/web test:run   # Web unit tests (Vitest, single run)
pnpm --filter fitspark-api test        # API unit tests (node:test)

# Backend (api/, deployed to Render)
pnpm dev:api                           # node --watch api/server.js (needs api/.env)
node api/scripts/set-admin.js <email>  # grant admin custom claim (--revoke to remove)

# Firebase local emulators (auth, firestore, hosting, storage)
firebase emulators:start

# Deployment
pnpm deploy:hosting:staging         # Build staging + deploy frontend
pnpm deploy:hosting:production      # Build production + deploy frontend
firebase deploy --only firestore:indexes
firebase deploy --only firestore:rules


# Seed Firestore (Admin SDK; needs a service account key, see packages/seeding/.env.example)
pnpm seed                   # exercises + workout plans → staging
pnpm seed:production        # → production
pnpm --filter @fitspark/seeding verify
node packages/seeding/scripts/seed-workout-history.js --email <email>  # sample workouts for one user
```

**Package manager**: `pnpm@9.15.9` required. **Node**: `20.x`.
**Firebase projects**: `fitspark-staging` (default) / `fitspark-production`. Switch with `firebase use <project>`.

---

## Architecture

### Monorepo Layout

```
apps/web/          React frontend (Vite)
packages/shared/   Shared Zod schemas + TypeScript types
packages/seeding/  Firestore seeding scripts
api/               Express server on Render: Google Health OAuth + sync, leaderboard aggregation
```

### Frontend (`apps/web/src/`)

- **Entry**: `main.tsx` → `App.tsx` (router) → `AuthProvider` wraps everything
- **UI lives in `src/overhaul/src/`** (the redesigned app): `routes/` are page components, `components/` the screens and layouts. `src/components/ui` holds shared shadcn primitives.
- **Routing**: React Router v6 in `App.tsx`; every page is `React.lazy`-loaded via the `page()` helper. Layouts (in `overhaul/src/components/layout/`):
  - `AuthLayout` — `/`, `/login`, `/signup`, `/verify`
  - `ProtectedRoute` → `AppLayout` (top header + `BottomNav`) — `/dashboard`, `/leaderboard`, `/profile`, `/plans`, `/teams`, `/progress`, etc. `ProtectedRoute` also redirects users who haven't finished `/onboarding`.
  - Standalone (no shell) — `/workout/:planId/:phaseId`, `/workout-summary/:planId/:phaseId`
- **Demo screens**: Social, Map, Workouts catalogue, Corporate, Challenges and Active Workout still use hard-coded data. They are only routed/linked when `VITE_SHOW_DEMO_SCREENS=true` (`lib/features.ts`). Wire them to Firestore before turning the flag on in production.
- **Auth**: `contexts/AuthContext.tsx` manages `currentUser` + `userProfile`. All Firebase auth calls go through `lib/authService.ts`. Sign-in is email/password or Google (`signInWithGoogle`: popup, redirect fallback when popups are blocked; creates `users/{uid}` on first sign-in). The Google provider must be enabled in Firebase Console → Authentication, and each hosting domain listed under Authorized domains.
- **Onboarding**: `lib/onboarding.ts` — done when `users/{uid}.onboardingCompleted` is true (or the older per-browser localStorage flag is set). On finish, `onboardingToProfile()` maps the answers onto `users/{uid}` (gender, `dateOfBirth`, height cm, weight kg, `fitnessExperience`, `weeklyDistanceGoalKm`, `notificationPrefs`, `joinCode` — redeemed on finish, cleared by the backend once used); invalid or skipped answers are left out. The Profile page's "Your details" card (`components/overhaul/ProfileDetailsCard.tsx`, form logic in `lib/profileDetails.ts`) shows and edits them; in `updateUserProfile`, a field set to `null` is deleted.
- **State**: TanStack Query for server state. React Context for auth.
- **Path alias**: `@/` maps to `apps/web/src/`.
- **Build**: `vite.config.ts` splits Firebase, React and Framer Motion into separate vendor chunks. Vitest supplies placeholder `VITE_FIREBASE_*` values, so tests need no `.env`.
- **Env files**: `.env*` files are gitignored (except `*.example`); real values live locally and in CI/hosting secrets.

### Firestore Collections

| Collection                         | Purpose                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------ |
| `users/{userId}`                   | User profile, fitness goals, Google Health connection state             |
| `teams/{teamId}`                   | Team membership (memberIds, leaderId), `currentMonthTotal` cache, `joinCode` |
| `teamJoinCodes/{CODE}`             | Join-code → `teamId` lookup; backend-only (no client read/write)          |
| `dailyActivityLogs/{logId}`        | Per-user daily steps + calories (`userId`, `date: YYYY-MM-DD`, `source`) |
| `monthlyLeaderboards/{YYYY-Month}` | Pre-aggregated team rankings; written by cron, read-only from frontend   |
| `workoutLogs/`                     | Individual workout session logs (indexed by userId + startTime)          |

### Leaderboard & Cron Flow

The leaderboard is **pre-computed, not query-time calculated**:

1. Activity is synced from Google Health → `dailyActivityLogs` (backend only; no manual input)
2. **cron-job.org** calls `POST /api/update-leaderboards` on the Render backend daily at 00:05 UTC:
   - Queries all active teams
   - Sums each member's `dailyActivityLogs` for the current month
   - Writes sorted results to `monthlyLeaderboards/{year}-{month}` (merge, not overwrite)
3. The leaderboard page reads the pre-built document directly — no aggregation at query time

**cron-job.org + Render is the only scheduler.** There are no Cloud Functions or GitHub Actions jobs (both were removed); don't add a second one.


### Firestore Security Rules Summary

- Users: read/write own document only
- `exercises`: read for signed-in users; write only with the `admin` custom claim (`isAdmin()`)
- Teams: members can read; leader can update; a non-leader member may only remove themselves (leave); create only with yourself as sole member + leader. Joining goes through the backend.
- `dailyActivityLogs`: authenticated users can read all; no client writes (backend only)
- `monthlyLeaderboards`: read-only for authenticated users (backend writes only)
- `workoutPrograms`: public programs readable by all authenticated users

---

## Google Health Sync (activity data)

Activity comes **only** from a connected source via the **Google Health API** (`health.googleapis.com/v4`, replaces the retired Google Fit API). Users cannot type in steps/calories: `dailyActivityLogs` is backend-write-only in `firestore.rules`, and the sync subtracts any data points Google marks `recordingMethod: MANUAL` (fallback: the `google-wearables` source family, which excludes manual data). Logic lives in `api/googleHealth.js` (unit tests: `cd api && npm test`).

Firestore user fields keep their historical names: `googleFitConnected`, `googleFitRefreshToken`, `googleFitLastSync`, plus `googleHealthApi: "google-health-v4"` marking a Health-API token. Users with old Google Fit tokens are auto-disconnected on next sync and must reconnect.

No Firebase Functions are used (Spark plan). All background work runs on the Render Express backend.

**Connect flow (user-initiated):**

1. User clicks "Connect Google Health" → `initiateGoogleFitConnect(uid)` in `apps/web/src/lib/googleFitService.ts`
2. Browser redirects to `GET /api/auth/google?userId={uid}` on Render backend
3. Backend redirects to Google consent (scope `googlehealth.activity_and_fitness.readonly`)
4. Google redirects to `GET /api/auth/google/callback` with auth code
5. Backend exchanges code for tokens, checks the scope was granted, stores the refresh token in `users/{uid}`, runs a first sync
6. Backend redirects to `/profile?googleFit=connected` (or `?googleFit=error&reason=...`)

**Sync flow (automated):**

- `POST /api/sync-google-fit` — called by **cron-job.org** every 6 hours with `API_SECRET_KEY`; syncs all connected users (last 7 days of steps, active calories, distance, by the user's local date)
- `POST /api/sync-google-fit/me` — called by frontend "Sync Now" button with Firebase ID token; returns 409 `{ reconnectRequired: true }` if the user must reconnect

**Leaderboard aggregation:**

- `POST /api/update-leaderboards` — called by **cron-job.org** daily at 00:05 UTC with `API_SECRET_KEY`

**Team join codes** (`api/teamCodes.js`, tests in `teamCodes.test.js`):

- `POST /api/teams/:teamId/join-code` — Firebase ID token; leader creates/replaces the code (old code stops working). Codes are 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, shown as `ABC-234`.
- `POST /api/teams/join` `{ code }` — Firebase ID token; adds the caller to the team in a transaction (rejects if already in another team, team full at 50, or code unknown). Rate-limited to 10 tries / 10 min per user. Frontend: `lib/teamCodeService.ts`, `components/teams/JoinTeamCard.tsx`, `TeamJoinCodeCard.tsx`; a code typed in onboarding is redeemed on finish.

**Keep-alive:**

- `GET /health` — pinged every 10 min by cron-job.org / UptimeRobot to prevent Render free tier sleep

### Backend Environment Variables (Render)

| Variable                | Description                                                                  |
| ----------------------- | ---------------------------------------------------------------------------- |
| `FIREBASE_PROJECT_ID`   | Firebase project ID                                                          |
| `FIREBASE_CLIENT_EMAIL` | Service account client email                                                 |
| `FIREBASE_PRIVATE_KEY`  | Service account private key (with `\n` for newlines)                         |
| `GOOGLE_CLIENT_ID`      | OAuth2 client ID from Google Cloud Console                                   |
| `GOOGLE_CLIENT_SECRET`  | OAuth2 client secret                                                         |
| `GOOGLE_REDIRECT_URI`   | Must match GCP: `https://<render-app>.onrender.com/api/auth/google/callback` |
| `API_SECRET_KEY`        | Shared secret for cron-job.org endpoint auth                                 |
| `FRONTEND_URL`          | e.g. `https://fitspark-staging.web.app` — used for post-OAuth redirects      |

### Frontend Environment Variables

| Variable       | Description                                                  |
| -------------- | ------------------------------------------------------------ |
| `VITE_API_URL` | Render backend URL, e.g. `https://<render-app>.onrender.com` |

## Current Focus

Ensuring fitness data (steps, calories, distance) is stored daily in `dailyActivityLogs` and aggregated nightly into `monthlyLeaderboards`. Key files:

- Backend: [api/server.js](api/server.js) — all OAuth, sync, and leaderboard endpoints
- Frontend service: [apps/web/src/lib/googleFitService.ts](apps/web/src/lib/googleFitService.ts)
- Sync logic: [api/googleHealth.js](api/googleHealth.js)
- UI: [apps/web/src/components/overhaul/ProfileView.tsx](apps/web/src/components/overhaul/ProfileView.tsx) — Connected Services card
- Leaderboard display: [apps/web/src/overhaul/src/routes/leaderboardRoute.tsx](apps/web/src/overhaul/src/routes/leaderboardRoute.tsx)
