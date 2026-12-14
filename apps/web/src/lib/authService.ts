import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile as updateFirebaseProfile,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
} from "firebase/auth";
import { doc, getDoc, setDoc, serverTimestamp, deleteField } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import type { User as FitSparkUser, UserRole } from "@fitspark/shared";
import type { ProfileUpdate } from "@/types/auth";

/** Writes the Firestore profile for a brand-new account. */
async function createUserDocument(user: User): Promise<void> {
  const userData: Omit<FitSparkUser, "createdAt" | "updatedAt"> = {
    uid: user.uid,
    email: user.email!,
    displayName: user.displayName || "",
    role: "user" as UserRole,
    onboardingCompleted: false,
    googleFitConnected: false,
    // Firestore rejects undefined values, so only add a photo when there is one.
    ...(user.photoURL ? { photoURL: user.photoURL } : {}),
  };

  await setDoc(doc(db, "users", user.uid), {
    ...userData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

/** Creates the profile on first sign-in; leaves an existing one untouched. */
async function ensureUserDocument(user: User): Promise<void> {
  const snapshot = await getDoc(doc(db, "users", user.uid));
  if (!snapshot.exists()) {
    await createUserDocument(user);
  }
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

function googleErrorMessage(code: string | undefined, message?: string): string {
  switch (code) {
    case "auth/account-exists-with-different-credential":
      return "This email is already registered with a password. Log in with your email and password instead.";
    case "auth/operation-not-allowed":
      return "Google sign-in isn't switched on for this app yet.";
    case "auth/unauthorized-domain":
      return "Google sign-in isn't allowed on this web address yet.";
    case "auth/user-disabled":
      return "This account has been disabled. Please contact support for assistance.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection and try again.";
    default:
      return `Google sign-in failed: ${message || "unknown error"}`;
  }
}

/**
 * Signs in (or signs up) with a Google account.
 *
 * Uses a popup, which works when the site and the Firebase auth domain differ
 * (e.g. web.app vs firebaseapp.com). Falls back to a full-page redirect only
 * when the browser blocks popups; completeGoogleRedirect() finishes that path.
 *
 * Resolves to null when the user closed the popup or a redirect has started.
 */
export async function signInWithGoogle(): Promise<User | null> {
  try {
    const { user } = await signInWithPopup(auth, googleProvider);
    await ensureUserDocument(user);
    return user;
  } catch (error: unknown) {
    const { code, message } = error as { code?: string; message?: string };
    if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
      return null;
    }
    if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    console.error("Google sign-in error:", code, message);
    throw new Error(googleErrorMessage(code, message));
  }
}

/** Finishes a redirect-based Google sign-in, if one is in progress. */
export async function completeGoogleRedirect(): Promise<User | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result) return null;
    await ensureUserDocument(result.user);
    return result.user;
  } catch (error: unknown) {
    const { code, message } = error as { code?: string; message?: string };
    throw new Error(googleErrorMessage(code, message));
  }
}

/**
 * Signs up a new user with email, password, and optional display name.
 * Creates a corresponding user document in Firestore.
 */
export async function signupUser(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const { user } = await createUserWithEmailAndPassword(auth, email, password);

  if (displayName) {
    await updateFirebaseProfile(user, { displayName });
  }

  await createUserDocument(user);

  return user;
}

/**
 * Logs in a user with email and password.
 * Throws a user-friendly error on failure.
 */
export async function loginUser(
  email: string,
  password: string
): Promise<User> {
  try {
    const userCredential = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );
    return userCredential.user;
  } catch (error: unknown) {
    // Type narrow the error to access Firebase auth error properties
    const firebaseError = error as { code?: string; message?: string };
    console.error("Firebase Auth Error:", firebaseError.code, firebaseError.message);
    // This detailed error handling is excellent. We keep it here.
    switch (firebaseError.code) {
      case "auth/invalid-credential":
        throw new Error(
          "The email or password you entered is incorrect. Please check your credentials and try again."
        );
      case "auth/user-not-found":
        throw new Error(
          "No account found with this email address. Please check your email or create a new account."
        );
      case "auth/too-many-requests":
        throw new Error(
          "Too many failed login attempts. Please wait a few minutes before trying again."
        );
      case "auth/user-disabled":
        throw new Error(
          "This account has been disabled. Please contact support for assistance."
        );
      case "auth/network-request-failed":
        throw new Error(
          "Network error. Please check your internet connection and try again."
        );
      default:
        console.error("❌ Unhandled auth error:", error);
        throw new Error(
          `Authentication error: ${firebaseError.message || "Unknown error occurred"}`
        );
    }
  }
}

/**
 * Logs out the current user.
 */
export function logoutUser(): Promise<void> {
  return signOut(auth);
}

/**
 * Sends a password reset email to the given email address.
 */
export function sendPasswordReset(email: string): Promise<void> {
  return sendPasswordResetEmail(auth, email);
}

/**
 * Fetches a user's profile from Firestore.
 */
export async function getUserProfile(
  uid: string
): Promise<FitSparkUser | null> {
  const userDoc = await getDoc(doc(db, "users", uid));
  if (userDoc.exists()) {
    return userDoc.data() as FitSparkUser;
  }
  return null;
}

/**
 * Updates a user's profile data in Firestore. A field set to null is removed.
 */
export function updateUserProfileData(
  uid: string,
  data: ProfileUpdate
): Promise<void> {
  const userRef = doc(db, "users", uid);
  const fields = Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, value === null ? deleteField() : value])
  );
  return setDoc(
    userRef,
    { ...fields, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

/**
 * Sets up a listener for authentication state changes.
 * The callback will be fired whenever the user logs in or out.
 */
export function onAuthChange(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Forces a refresh of the user's ID token.
 */
export function forceTokenRefresh(user: User): Promise<string> {
  return user.getIdToken(true);
}
