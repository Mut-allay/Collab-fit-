/**
 * Grant or revoke the `admin` custom claim used by firestore.rules (isAdmin()).
 *
 *   node scripts/set-admin.js someone@example.com          # grant
 *   node scripts/set-admin.js someone@example.com --revoke # revoke
 *
 * Reads the same Firebase Admin env vars as server.js (api/.env).
 * The user must sign out and back in (or refresh their ID token) to pick it up.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getAdminCredential } from '../adminCredential.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const [email, flag] = process.argv.slice(2);
if (!email) {
  console.error('Usage: node scripts/set-admin.js <email> [--revoke]');
  process.exit(1);
}

initializeApp({ credential: getAdminCredential() });
const auth = getAuth();

const user = await auth.getUserByEmail(email);
const claims = { ...(user.customClaims || {}) };
if (flag === '--revoke') delete claims.admin;
else claims.admin = true;

await auth.setCustomUserClaims(user.uid, claims);
console.log(`${flag === '--revoke' ? 'Revoked' : 'Granted'} admin for ${email} (${user.uid})`);
