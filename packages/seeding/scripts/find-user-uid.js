/**
 * Print the Firebase Auth UID for an email address.
 *
 *   node scripts/find-user-uid.js --email someone@example.com [--production]
 */
const { auth, getArg } = require("./admin");

async function findUserByEmail(email) {
  try {
    const user = await auth.getUserByEmail(email);
    console.log(`✅ ${user.email} → UID ${user.uid}`);
    return user.uid;
  } catch (error) {
    if (error.code === "auth/user-not-found") {
      console.log(`❌ No user with email ${email}`);
      return null;
    }
    throw error;
  }
}

if (require.main === module) {
  const email = getArg("email");
  if (!email) {
    console.error("Usage: node scripts/find-user-uid.js --email <email> [--production]");
    process.exit(1);
  }
  findUserByEmail(email)
    .then((uid) => process.exit(uid ? 0 : 1))
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}

module.exports = { findUserByEmail };
