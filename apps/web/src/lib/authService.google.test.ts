import { describe, it, expect, vi, beforeEach } from "vitest";

const fb = vi.hoisted(() => ({
  signInWithPopup: vi.fn(),
  signInWithRedirect: vi.fn(),
  getRedirectResult: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  GoogleAuthProvider: class {
    setCustomParameters() {}
  },
  signInWithPopup: fb.signInWithPopup,
  signInWithRedirect: fb.signInWithRedirect,
  getRedirectResult: fb.getRedirectResult,
  signInWithEmailAndPassword: vi.fn(),
  createUserWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChanged: vi.fn(),
  updateProfile: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  doc: (_db: unknown, ...path: string[]) => path.join("/"),
  getDoc: fb.getDoc,
  setDoc: fb.setDoc,
  serverTimestamp: () => "ts",
}));
vi.mock("@/lib/firebase", () => ({ auth: {}, db: {} }));

import { signInWithGoogle, completeGoogleRedirect } from "./authService";

const user = { uid: "u1", email: "a@example.com", displayName: "Ann", photoURL: null };

describe("signInWithGoogle", () => {
  beforeEach(() => vi.clearAllMocks());

  it("creates a profile on first sign-in", async () => {
    fb.signInWithPopup.mockResolvedValue({ user });
    fb.getDoc.mockResolvedValue({ exists: () => false });
    await expect(signInWithGoogle()).resolves.toBe(user);
    expect(fb.setDoc).toHaveBeenCalledTimes(1);
    const [path, data] = fb.setDoc.mock.calls[0] as [string, Record<string, unknown>];
    expect(path).toBe("users/u1");
    expect(data).toMatchObject({ uid: "u1", email: "a@example.com", displayName: "Ann", role: "user", onboardingCompleted: false });
    expect(data).not.toHaveProperty("photoURL"); // no undefined/null fields
  });

  it("leaves an existing profile alone", async () => {
    fb.signInWithPopup.mockResolvedValue({ user });
    fb.getDoc.mockResolvedValue({ exists: () => true });
    await signInWithGoogle();
    expect(fb.setDoc).not.toHaveBeenCalled();
  });

  it("returns null when the user closes the popup", async () => {
    fb.signInWithPopup.mockRejectedValue({ code: "auth/popup-closed-by-user" });
    await expect(signInWithGoogle()).resolves.toBeNull();
  });

  it("falls back to a redirect when popups are blocked", async () => {
    fb.signInWithPopup.mockRejectedValue({ code: "auth/popup-blocked" });
    await expect(signInWithGoogle()).resolves.toBeNull();
    expect(fb.signInWithRedirect).toHaveBeenCalled();
  });

  it("explains an email already registered with a password", async () => {
    fb.signInWithPopup.mockRejectedValue({ code: "auth/account-exists-with-different-credential" });
    await expect(signInWithGoogle()).rejects.toThrow(/already registered with a password/);
  });

  it("finishes a redirect sign-in and creates the profile", async () => {
    fb.getRedirectResult.mockResolvedValue({ user });
    fb.getDoc.mockResolvedValue({ exists: () => false });
    await expect(completeGoogleRedirect()).resolves.toBe(user);
    expect(fb.setDoc).toHaveBeenCalledTimes(1);
  });

  it("does nothing when no redirect is pending", async () => {
    fb.getRedirectResult.mockResolvedValue(null);
    await expect(completeGoogleRedirect()).resolves.toBeNull();
  });
});
