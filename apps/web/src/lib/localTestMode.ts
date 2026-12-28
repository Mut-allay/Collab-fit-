import { connectAuthEmulator, signInWithEmailAndPassword } from "firebase/auth";
import { connectFirestoreEmulator } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { signupUser } from "@/lib/authService";

/**
 * Local UI testing without a login screen: talks to the Firebase emulators and
 * signs in a throwaway user. Only loaded by the dev server (see main.tsx), and
 * only for a "demo-" project, which Firebase never connects to a real one.
 */
export async function startLocalTestMode(): Promise<void> {
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "";
  if (!projectId.startsWith("demo-")) {
    throw new Error("Local test mode needs a demo- Firebase project.");
  }

  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);

  const email = import.meta.env.VITE_LOCAL_TEST_EMAIL;
  const password = import.meta.env.VITE_LOCAL_TEST_PASSWORD;
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch {
    // First run, or the emulators were restarted: create the user.
    await signupUser(email, password, "Test Runner");
  }
}
