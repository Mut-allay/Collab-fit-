# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

---

## Project Overview

**Fit & Lit** (internal name FitSpark) is a steps and running competition app — not a workout tracker. Steps, calories and distance are synced from users' phones/wearables via the Google Health API (never typed in). Users compete on:

- **Team leaderboards** — monthly, pre-computed by cron.
- **Team battles** (`/challenges`) — a team leader starts a battle (steps, distance or calories between two dates) and shares a code; other team leaders join with it.
- **Corporate hub** (`/corporate`) — a company is set up by its admin; colleagues join with a code and add their department. Colleagues, departments, and companies (by average steps per employee) are ranked monthly.
- **Trail map** (`/map`) — runners draw jogging trails, suggest/vouch for safe ones, and pin danger spots.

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
pnpm seed                   # exercises + workout plans → staging (legacy; the app no longer shows them)
pnpm seed:production        # → production
pnpm --filter @fitspark/seeding verify
node packages/seeding/scripts/seed-workout-history.js --email <email>  # sample workouts for one user
```

**Package manager**: `pnpm@9.15.9` required. **Node**: `20.x`.
**Firebase projects**: `fitspark-staging` (default) / `fitspark-2` (production). Switch with `firebase use <project>`.

---

## Architecture

### Monorepo Layout

```
apps/web/          React frontend (Vite)
packages/shared/   Shared Zod schemas + TypeScript types
packages/seeding/  Firestore seeding scripts
api/               Express server on Render: Google Health OAuth + sync, leaderboard aggregation
mobile/            Expo Go shell around the web app (own npm install, not in the pnpm workspace; see mobile/README.md)
```

### Frontend (`apps/web/src/`)

- **Entry**: `main.tsx` → `App.tsx` (router) → `AuthProvider` wraps everything
- **UI lives in `src/overhaul/src/`** (the redesigned app): `routes/` are page components, `components/` the screens and layouts. `src/components/ui` holds shared shadcn primitives.
- **Routing**: React Router v6 in `App.tsx`; every page is `React.lazy`-loaded via the `page()` helper. Layouts (in `overhaul/src/components/layout/`):
  - `AuthLayout` — `/`, `/login`, `/signup`
  - `ProtectedRoute` → `AppLayout` (top header + `BottomNav`) — `/dashboard`, `/challenges`, `/map`, `/corporate`, `/leaderboard`, `/profile`, `/teams`. `ProtectedRoute` also redirects users who haven't finished `/onboarding`.
- **Bottom nav**: Home, Battles (`/challenges`), Map, Corporate, Ranks (`/leaderboard`). Teams (`/teams`) is reached from Battles and Home; Profile from the avatar on Home.
- **Map**: `routes/MapPage.tsx` (Leaflet + react-leaflet, CARTO dark tiles from `basemaps.cartocdn.com`, OSM/CARTO credit shown in the bottom sheet). Data and limits in `lib/mapService.ts` (mirrored in `firestore.rules`).
- **Activity history**: `routes/StepsPage.tsx` (`/steps?metric=steps|calories|distance`, opened from the rings and Weekly Steps on Home): day/week/month/6-month/year views and a per-day sync check. Data in `hooks/useStepHistory.ts`, calculations in `lib/stepHistory.ts`.
- **Battles / Corporate**: `routes/ChallengesPage.tsx`, `routes/CorporatePage.tsx`; data in `lib/competitionService.ts`.
- **Demo screens**: only the Social feed still uses hard-coded data; it is routed only when `VITE_SHOW_DEMO_SCREENS=true` (`lib/features.ts`).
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
| `activityHistory/{uid}`            | Copy of a user's last 400 days from Google Health, for `/steps` only; backend-only, never scored |
| `monthlyLeaderboards/{YYYY-Month}` | Pre-aggregated team rankings; written by cron, read-only from frontend   |
| `trails/{id}`                      | Jogging routes (points, distance, `safe`, `safeVoterIds`); client-written, validated by rules |
| `hazards/{id}`                     | Danger pins (lat/lng, category, note, `confirmIds`); client-written, validated by rules |
| `challenges/{id}`                  | Team battles + `standings`; backend-written, readable by members of its teams |
| `challengeJoinCodes/{CODE}`        | Battle code → `challengeId`; backend-only                                 |
| `companies/{id}`                   | Company (`adminIds`, `memberIds`, `joinCode`); backend-written, readable by its members |
| `companies/{id}/leaderboards/{YYYY-MM}` | Colleague + department rankings; backend-written                     |
| `companyJoinCodes/{CODE}`          | Company code → `companyId`; backend-only                                  |
| `corporateLeaderboards/{YYYY-MM}`  | Companies ranked by avg steps per employee; readable by any signed-in user |

### Leaderboard & Cron Flow

The leaderboard is **pre-computed, not query-time calculated**:

1. Activity is synced from Google Health → `dailyActivityLogs` (backend only; no manual input)
2. **cron-job.org** calls `POST /api/update-leaderboards` on the Render backend daily at 00:05 UTC:
   - Queries all active teams
   - Sums each member's `dailyActivityLogs` for the current month
   - Writes sorted results to `monthlyLeaderboards/{year}-{month}` (merge, not overwrite)
   - Rescores team battles and company/corporate leaderboards (also done after each 6-hourly bulk sync)
3. The leaderboard page reads the pre-built document directly — no aggregation at query time

**cron-job.org + Render is the only scheduler.** There are no Cloud Functions or GitHub Actions jobs (both were removed); don't add a second one.


### Firestore Security Rules Summary

- Users: read/write own document only
- `exercises`: read for signed-in users; write only with the `admin` custom claim (`isAdmin()`)
- Teams: members can read; leader can update; a non-leader member may only remove themselves (leave); create only with yourself as sole member + leader. Joining goes through the backend.
- `dailyActivityLogs`: authenticated users can read all; no client writes (backend only)
- `monthlyLeaderboards`: read-only for authenticated users (backend writes only)
- `trails` / `hazards`: any signed-in user reads; create your own (field/size checks); delete your own; the only update allowed is adding/removing your own uid in `safeVoterIds` / `confirmIds`
- `challenges`, `companies` (+ `leaderboards`), all `*JoinCodes`: backend writes only; see the collection table for reads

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
- `POST /api/sync-google-fit/me` — called by frontend "Sync Now" button with Firebase ID token; returns 409 `{ reconnectRequired: true }` if the user must reconnect, or 409 `{ setupRequired: true }` if their Google account has no Google Health profile yet (they must set up the Google Health app; the connection is kept)

- `POST /api/activity-history/me` `{ refresh? }` — Firebase ID token; the caller's last 400 days straight from Google Health (`api/history.js`, tests in `history.test.js`), cached in `activityHistory/{uid}` for 10 minutes. Display only: kept out of `dailyActivityLogs` so old steps can't change competition scores.

**Leaderboard aggregation:**

- `POST /api/update-leaderboards` — called by **cron-job.org** daily at 00:05 UTC with `API_SECRET_KEY`

**Team join codes** (`api/teamCodes.js`, tests in `teamCodes.test.js`):

- `POST /api/teams/:teamId/join-code` — Firebase ID token; leader creates/replaces the code (old code stops working). Codes are 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, shown as `ABC-234`.
- `POST /api/teams/join` `{ code }` — Firebase ID token; adds the caller to the team in a transaction (rejects if already in another team, team full at 50, or code unknown). Rate-limited to 10 tries / 10 min per user. Frontend: `lib/teamCodeService.ts`, `components/teams/JoinTeamCard.tsx`, `TeamJoinCodeCard.tsx`; a code typed in onboarding is redeemed on finish.

**Team battles** (`api/challenges.js`, tests in `challenges.test.js`) — Firebase ID token:

- `POST /api/challenges` `{ name, metric: steps|distance|calories, startDate, endDate }` — team leader only; max 92 days; returns a code.
- `POST /api/challenges/join` `{ code }` — another team's leader; max 8 teams. Rate-limited like team joins.
- Standings are recomputed by `refreshChallenges` after the 6-hourly bulk sync, in `/api/update-leaderboards`, and shortly after a create/join. A battle keeps updating for 3 days after it ends (late syncs), then `finalized: true`.

**Corporate hub** (`api/companies.js`, tests in `companies.test.js`) — Firebase ID token:

- `POST /api/companies` `{ name, department? }` — creator becomes admin. `POST /api/companies/join` `{ code, department? }`. `POST /api/companies/leave` (last admin out hands admin to the next member; last member out closes the company). `POST /api/companies/:id/join-code` (admin replaces the code).
- `refreshCompanyLeaderboards` writes each company's monthly board and `corporateLeaderboards/{YYYY-MM}` on the same schedule as battles (and the previous month during the first 3 days of a month).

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
| `VITE_CARTO_API_KEY` | Free CARTO basemaps key; without it the map shows an "API KEY REQUIRED" watermark |

## Current Focus

Ensuring fitness data (steps, calories, distance) is stored daily in `dailyActivityLogs` and aggregated nightly into `monthlyLeaderboards`. Key files:

- Backend: [api/server.js](api/server.js) — all OAuth, sync, and leaderboard endpoints
- Frontend service: [apps/web/src/lib/googleFitService.ts](apps/web/src/lib/googleFitService.ts)
- Sync logic: [api/googleHealth.js](api/googleHealth.js)
- UI: [apps/web/src/components/overhaul/ProfileView.tsx](apps/web/src/components/overhaul/ProfileView.tsx) — Connected Services card
- Leaderboard display: [apps/web/src/overhaul/src/routes/leaderboardRoute.tsx](apps/web/src/overhaul/src/routes/leaderboardRoute.tsx)
- Battles / corporate scoring: [api/challenges.js](api/challenges.js), [api/companies.js](api/companies.js)
- Trail map: [apps/web/src/overhaul/src/routes/MapPage.tsx](apps/web/src/overhaul/src/routes/MapPage.tsx), [apps/web/src/lib/mapService.ts](apps/web/src/lib/mapService.ts)
