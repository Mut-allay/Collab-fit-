/**
 * Firebase web config for the seeding scripts, read from the same env files
 * the web app uses — nothing is hard-coded here.
 *
 *   loadFirebaseConfig("staging")    -> apps/web/.env.staging
 *   loadFirebaseConfig("production") -> apps/web/.env.production
 *
 * A matching `.env.<mode>.local` file, or real environment variables with
 * the same VITE_FIREBASE_* names, override the file values.
 */
const fs = require("fs");
const path = require("path");

const WEB_DIR = path.resolve(__dirname, "../../../apps/web");

function parseEnvFile(file) {
  if (!fs.existsSync(file)) return {};
  const vars = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!m) continue;
    vars[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return vars;
}

function loadFirebaseConfig(mode) {
  const files = [`.env.${mode}`, `.env.${mode}.local`].map((f) => path.join(WEB_DIR, f));
  const env = Object.assign({}, ...files.map(parseEnvFile));
  const get = (k) => process.env[k] || env[k];

  const config = {
    apiKey: get("VITE_FIREBASE_API_KEY"),
    authDomain: get("VITE_FIREBASE_AUTH_DOMAIN"),
    projectId: get("VITE_FIREBASE_PROJECT_ID"),
    storageBucket: get("VITE_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: get("VITE_FIREBASE_MESSAGING_SENDER_ID"),
    appId: get("VITE_FIREBASE_APP_ID"),
    measurementId: get("VITE_FIREBASE_MEASUREMENT_ID"),
  };

  const missing = ["apiKey", "authDomain", "projectId", "appId"].filter((k) => !config[k]);
  if (missing.length) {
    throw new Error(
      `Missing Firebase config (${missing.join(", ")}) for "${mode}". ` +
        `Create apps/web/.env.${mode} from apps/web/.env.example.`
    );
  }
  return config;
}

module.exports = { loadFirebaseConfig };
