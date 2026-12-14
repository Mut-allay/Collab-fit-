# Fit & Lit — deploy checklist

Click-by-click steps to put the app live. Do **staging** (`fitspark-staging`) first,
check it works, then repeat for **production** (`fitspark-production`) — Part 8.

Where things run:

| Piece | Where | Deployed by |
| --- | --- | --- |
| Web app | Firebase Hosting | `pnpm deploy:hosting:staging` from your computer |
| Sign-in, database, rules | Firebase Auth + Firestore | Firebase Console + `firebase deploy` |
| Backend (Google Health sync, codes, scoring) | Render (`api/`) | Render, from GitHub |
| Schedules | cron-job.org | its website |
| Step data | Google Health API | Google Cloud Console |

Console menus get renamed from time to time; if a label below doesn't match
exactly, look for the closest one.

**Secrets:** service-account keys, the OAuth client secret and `API_SECRET_KEY`
go only into Render's Environment tab, cron-job.org headers, or your local
`api/.env`. Never into git, the web `.env.*` files, or a chat.

---

## Part 0 — Get the code onto the branch you deploy

1. On GitHub, open PR #6 (`claude/sleepy-shannon-qtg3aj` → `dev`), review, **Merge**.
2. Decide which branch Render deploys (Part 4). Simplest: staging from `dev`,
   production from `main` (merge `dev` → `main` when staging looks good).
3. On your computer:
   ```bash
   git checkout dev && git pull
   corepack enable && pnpm install     # needs Node 20 and pnpm 9.15.9
   npm install -g firebase-tools
   firebase login
   ```

---

## Part 1 — Firebase project setup (one-time)

Open <https://console.firebase.google.com> → **fitspark-staging**.

### 1a. Firestore database
1. **Build → Firestore Database**. If you see **Create database**, click it,
   choose **Production mode**, pick the location (staging uses `nam7`; the
   location can't be changed later), **Enable**.

### 1b. Sign-in methods
1. **Build → Authentication → Get started** (if shown).
2. **Sign-in method** tab → **Email/Password** → enable → **Save**.
3. **Add new provider → Google** → enable → choose a support email → **Save**.
4. **Settings** tab → **Authorized domains**. `fitspark-staging.web.app`,
   `fitspark-staging.firebaseapp.com` and `localhost` should be listed. Add any
   custom domain you'll use.

### 1c. Web app keys (public — safe in the frontend)
1. ⚙️ **Project settings → General → Your apps**. If there's no web app, click
   **</>** and register one (no Hosting checkbox needed).
2. Copy the `firebaseConfig` values. You'll paste them in Part 5.

### 1d. Service account (secret — backend only)
1. ⚙️ **Project settings → Service accounts → Generate new private key → Generate key**.
2. A `.json` file downloads. Keep it somewhere private; you'll paste it into
   Render in Part 4. Delete the download once Render has it.

---

## Part 2 — Google Cloud: Health API + OAuth client (one-time)

Open <https://console.cloud.google.com> and pick the **fitspark-staging** project
in the top bar (Firebase projects are Google Cloud projects).

### 2a. Turn on the API
1. **APIs & Services → Library** → search **Google Health API** → **Enable**.

### 2b. Consent screen
1. **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform**).
2. **Branding**: app name `Fit & Lit`, support email, developer contact email → **Save**.
3. **Audience**: User type **External**. Leave status **Testing** for now.
   Under **Test users → Add users**, add the Google account of everyone who will
   connect Google Health (max 100 while testing).
4. **Data access → Add or remove scopes** → paste
   `https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly`
   → **Add to table → Update → Save**.

> While the app is in **Testing**, Google expires these connections after about
> 7 days, so testers will need to press "Connect Google Health" again weekly.
> Removing that limit means **Publish app** and passing Google's verification
> for this scope — start that once staging works; it can take weeks.

### 2c. OAuth client
1. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Application type **Web application**, name `Fit & Lit backend (staging)`.
3. **Authorized redirect URIs → Add URI**:
   `https://<your-render-service>.onrender.com/api/auth/google/callback`
   (you'll know the exact Render URL after Part 4 step 3 — come back and fill it in;
   add `http://localhost:3000/api/auth/google/callback` too if you run the API locally).
4. **Create**. Copy the **Client ID** and **Client secret** for Part 4.

---

## Part 3 — Rules and indexes

From the repo root:

```bash
firebase use fitspark-staging
firebase deploy --only firestore:rules,firestore:indexes
```

Then in Firebase Console → **Firestore Database → Indexes**, wait until every
index says **Enabled** (a few minutes). Until then the dashboard, leaderboard and
Battles pages can show "query requires an index" errors.

(Storage isn't used by the app, so there's no need to deploy `storage.rules`.)

---

## Part 4 — Backend on Render

1. <https://dashboard.render.com> → **New + → Web Service** → connect GitHub →
   choose **Collab-fit-**.
2. Settings:
   - **Name**: e.g. `fitlit-api-staging`
   - **Branch**: `dev`
   - **Root Directory**: `api`
   - **Runtime**: Node · **Build command**: `npm install` · **Start command**: `npm start`
   - **Instance type**: Free
3. **Environment → Add environment variable**, one per row:

   | Key | Value |
   | --- | --- |
   | `NODE_VERSION` | `20` |
   | `FIREBASE_SERVICE_ACCOUNT` | the whole contents of the Part 1d `.json` file |
   | `GOOGLE_CLIENT_ID` | from Part 2c |
   | `GOOGLE_CLIENT_SECRET` | from Part 2c |
   | `GOOGLE_REDIRECT_URI` | `https://<this-service>.onrender.com/api/auth/google/callback` |
   | `FRONTEND_URL` | `https://fitspark-staging.web.app,https://fitspark-staging.firebaseapp.com` (first one is where users land after connecting) |
   | `API_SECRET_KEY` | a long random string — e.g. run `openssl rand -hex 32` and paste the output |

4. **Create Web Service** and wait for **Live**. Copy the service URL
   (`https://….onrender.com`) and, if you haven't, put the callback URL into
   Google Cloud (Part 2c step 3) — it must match `GOOGLE_REDIRECT_URI` exactly.
5. Check: open `https://<service>.onrender.com/health` → you should see
   `{"status":"ok",…}`.
6. Render redeploys automatically when you push to the branch. To redeploy by
   hand: service page → **Manual Deploy → Deploy latest commit**.

---

## Part 5 — Web app on Firebase Hosting

1. Create `apps/web/.env.staging` (gitignored) with:
   ```bash
   VITE_FIREBASE_API_KEY=...            # from Part 1c
   VITE_FIREBASE_AUTH_DOMAIN=fitspark-staging.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=fitspark-staging
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_API_URL=https://<your-render-service>.onrender.com   # no trailing slash
   ```
   Nothing secret goes in this file — everything in it ends up in the browser.
2. Deploy:
   ```bash
   pnpm deploy:hosting:staging
   ```
3. Open `https://fitspark-staging.web.app`.

---

## Part 6 — Schedules on cron-job.org

<https://cron-job.org> → sign up → **Cronjobs → Create cronjob**. Make three:

| Title | URL | Schedule | Method | Header |
| --- | --- | --- | --- | --- |
| Keep awake | `https://<service>.onrender.com/health` | every 10 minutes | GET | — |
| Sync steps | `https://<service>.onrender.com/api/sync-google-fit` | every 6 hours | POST | `Authorization: Bearer <API_SECRET_KEY>` |
| Leaderboards | `https://<service>.onrender.com/api/update-leaderboards` | daily at 00:05, time zone UTC | POST | `Authorization: Bearer <API_SECRET_KEY>` |

For the POST jobs: open the **Advanced** tab → **Request method: POST** →
**Headers → Add** → key `Authorization`, value `Bearer ` followed by your key
(one space after `Bearer`). Save, then **Test run** each — expect **200**
(a 401 means the header doesn't match Render's `API_SECRET_KEY`).

If a job shows a timeout, check Render → **Logs**: the work usually still
finishes after cron-job.org stops waiting.

> Render's free plan gives one always-on service per month. Run the keep-awake
> job for production only; a sleeping staging backend just takes ~30 s to wake.

---

## Part 7 — Smoke test (staging)

Use a Google account you added as a test user in Part 2b.

- [ ] Sign up with email, and separately with **Continue with Google**.
- [ ] Finish onboarding; you land on Home.
- [ ] Home → **Connect Google Health** → Google consent → you return to Profile, shown as connected.
- [ ] **Sync now** shows steps (needs some steps recorded on that phone/watch).
- [ ] Battles → create a team, copy its join code; from a second account join with it.
- [ ] As leader, **Start a battle**, then join it from another team's leader with the code.
- [ ] Corporate → create a company; join from the second account with the code and a department.
- [ ] Map → create a trail, pin a danger spot, vouch/confirm from the second account.
- [ ] Run the **Leaderboards** cron job by hand → Ranks, battle and corporate boards fill in.
- [ ] (Optional) make yourself admin: put the staging service-account values in
      `api/.env`, then `node api/scripts/set-admin.js <your-email>`; sign out and in.

---

## Part 8 — Production

Repeat Parts 1–6 with these differences:

| | Staging | Production |
| --- | --- | --- |
| Firebase / Cloud project | `fitspark-staging` | `fitspark-production` |
| `firebase use` | `fitspark-staging` | `fitspark-production` |
| Render service | `fitlit-api-staging`, branch `dev` | `fitlit-api`, branch `main` |
| Service account, OAuth client, `API_SECRET_KEY` | staging ones | **new** ones — don't reuse |
| `FRONTEND_URL` | `fitspark-staging.web.app,…` | `https://fitspark-production.web.app,https://fitspark-production.firebaseapp.com` |
| Web env file | `apps/web/.env.staging` | `apps/web/.env.production` |
| Deploy web | `pnpm deploy:hosting:staging` | `pnpm deploy:hosting:production` |
| cron-job.org | optional | all three jobs |

Before production: merge `dev` → `main`, and run Part 7 again on the production URL.

---

## Every later release

1. Merge to `dev` → Render staging redeploys by itself.
2. If `firestore.rules` or `firestore.indexes.json` changed:
   `firebase use fitspark-staging && firebase deploy --only firestore:rules,firestore:indexes`.
3. `pnpm deploy:hosting:staging`, check it.
4. Merge `dev` → `main`, then the same two commands with `fitspark-production` /
   `pnpm deploy:hosting:production`.

## If something breaks

| Symptom | Likely cause |
| --- | --- |
| "Missing or insufficient permissions" | Rules not deployed to this project (Part 3) |
| "The query requires an index" | Indexes still building or not deployed (Part 3) |
| Google sign-in popup closes with an error | Google provider off, or domain missing from Authorized domains (Part 1b) |
| Google Health: `redirect_uri_mismatch` | Render `GOOGLE_REDIRECT_URI` ≠ the URI in Google Cloud (Part 2c) |
| Google Health: "access blocked / app not verified" | That Google account isn't a test user (Part 2b) |
| Connect works, then stops after a week | Testing-mode 7-day expiry (Part 2b note) — reconnect, or publish the app |
| Join codes / battles / sync fail with a network or CORS error | `VITE_API_URL` wrong, or the site's URL isn't in `FRONTEND_URL` |
| Backend won't start: "Set FIREBASE_SERVICE_ACCOUNT…" | Service-account variable missing or pasted incompletely (Part 4) |
| Cron jobs return 401 | `Authorization` header doesn't match `API_SECRET_KEY` |
