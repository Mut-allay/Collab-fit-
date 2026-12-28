import type { User as FitSparkUser } from "@fitspark/shared";
import type { OnboardingMetrics } from "@/overhaul/src/types";

const ONBOARDING_FLAG = "fitlit-onboarding-complete";

type ProfileLike = { onboardingCompleted?: boolean } | null | undefined;

/**
 * True when the user has finished onboarding: recorded on their profile (works
 * on any device) or, for older accounts, in this browser's local storage.
 */
export function isOnboardingComplete(profile: ProfileLike): boolean {
  if (profile?.onboardingCompleted) return true;
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem(ONBOARDING_FLAG) === "true";
}

export function markOnboardingCompleteLocally(): void {
  window.localStorage.setItem(ONBOARDING_FLAG, "true");
}

export function postLoginPath(profile: ProfileLike): string {
  return isOnboardingComplete(profile) ? "/dashboard" : "/onboarding";
}

// ─── Saving onboarding answers ───────────────────────────────────────────────


const GENDER_MAP: Record<string, FitSparkUser["gender"]> = {
  male: "male",
  female: "female",
  "non-binary": "other",
  "prefer-not": "prefer_not_to_say",
};

export const HEIGHT_CM = { min: 50, max: 272 };
export const WEIGHT_KG = { min: 20, max: 400 };
export const WEEKLY_KM = { min: 1, max: 500 };

/** Parses a typed number and keeps it only if it falls in [min, max]. */
export function numberInRange(value: unknown, min: number, max: number): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}

export function validBirthDate(value: string | undefined, today = new Date()): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const dob = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return undefined;
  const age = (today.getTime() - dob.getTime()) / (365.25 * 24 * 3600 * 1000);
  return age >= 13 && age <= 120 ? value : undefined;
}

/**
 * Turns the onboarding answers into profile fields. Answers that were skipped
 * or don't make sense are left out (Firestore rejects undefined values, and a
 * merge write then keeps whatever the profile already had).
 */
export function onboardingToProfile(
  m: OnboardingMetrics,
  today = new Date()
): Partial<FitSparkUser> {
  const out: Partial<FitSparkUser> = { onboardingCompleted: true };

  const gender = m.gender ? GENDER_MAP[m.gender] : undefined;
  if (gender) out.gender = gender;

  const dob = validBirthDate(m.dateOfBirth, today);
  if (dob) out.dateOfBirth = dob;

  const height = numberInRange(m.height, HEIGHT_CM.min, HEIGHT_CM.max);
  if (height !== undefined) out.height = height;

  const weight = numberInRange(m.weight, WEIGHT_KG.min, WEIGHT_KG.max);
  if (weight !== undefined) out.weight = weight;

  if (m.fitnessLevel) out.fitnessExperience = m.fitnessLevel;

  // The slider shows 20 km until it is moved, so save what the user saw.
  out.weeklyDistanceGoalKm = Math.round(numberInRange(m.weeklyGoal, WEEKLY_KM.min, WEEKLY_KM.max) ?? 20);

  // The boxes show as ticked until they are changed, so save what the user saw.
  out.notificationPrefs = {
    dailyMotivation: m.dailyMotivation ?? true,
    weeklySummary: m.weeklySummary ?? true,
    runReminders: m.runReminders ?? true,
  };

  const code = m.joinCode?.trim().toUpperCase();
  if (code) out.joinCode = code.slice(0, 40);

  return out;
}
