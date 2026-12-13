/**
 * Shared Firebase Admin SDK setup for the seeding scripts.
 *
 * The Admin SDK uses a service account and bypasses Firestore security rules,
 * so the scripts can write admin-only collections such as `exercises`.
 *
 * Target project: staging by default; pass `--production` to target production.
 *
 * Credentials (first one found wins), read from the environment or from a
 * gitignored `packages/seeding/.env.<staging|production>` file:
 *   - FIREBASE_SERVICE_ACCOUNT        service-account JSON on one line
 *   - FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 *   - GOOGLE_APPLICATION_CREDENTIALS  path to a service-account JSON file
 *
 * Get a key from Firebase Console → Project settings → Service accounts →
 * Generate new private key. Never commit it.
 */
const fs = require("fs");
const path = require("path");
const admin = require("firebase-admin");

const PROJECTS = {
  staging: "fitspark-staging",
  production: "fitspark-production",
};

const args = process.argv.slice(2);
const mode = args.includes("--production") ? "production" : "staging";
const expectedProjectId = PROJECTS[mode];

/** Value of `--name value` or `--name=value`, else undefined. */
function getArg(name) {
  const flag = `--${name}`;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === flag) return args[i + 1];
    if (args[i].startsWith(`${flag}=`)) return args[i].slice(flag.length + 1);
  }
  return undefined;
}

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

function loadServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (raw) return JSON.parse(raw);

  const { FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY } = process.env;
  if (FIREBASE_PROJECT_ID && FIREBASE_CLIENT_EMAIL && FIREBASE_PRIVATE_KEY) {
    return {
      project_id: FIREBASE_PROJECT_ID,
      client_email: FIREBASE_CLIENT_EMAIL,
      private_key: FIREBASE_PRIVATE_KEY,
    };
  }

  const file = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (file) return JSON.parse(fs.readFileSync(path.resolve(file), "utf8"));

  return null;
}

function init() {
  loadEnvFile(path.resolve(__dirname, "..", `.env.${mode}`));

  const sa = loadServiceAccount();
  if (!sa) {
    throw new Error(
      `No Firebase Admin credentials for ${mode}. Set FIREBASE_SERVICE_ACCOUNT, ` +
        `FIREBASE_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY or GOOGLE_APPLICATION_CREDENTIALS ` +
        `(env or packages/seeding/.env.${mode}). See scripts/admin.js.`
    );
  }
  if (sa.project_id !== expectedProjectId) {
    throw new Error(
      `Credentials are for "${sa.project_id}" but this run targets ${mode} ` +
        `("${expectedProjectId}"). ${mode === "staging" ? "Pass --production or use" : "Use"} ` +
        `the matching service account.`
    );
  }

  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: sa.project_id,
        clientEmail: sa.client_email,
        privateKey: sa.private_key.replace(/\\n/g, "\n"),
      }),
      projectId: sa.project_id,
    });
  }

  console.log(`🔐 Firebase Admin → ${sa.project_id} (${mode})\n`);
  return { db: admin.firestore(), auth: admin.auth() };
}

const { db, auth } = init();

module.exports = { admin, db, auth, mode, projectId: expectedProjectId, getArg };
