import type { User as FitSparkUser } from "@fitspark/shared";
import type { ProfileUpdate } from "@/types/auth";
import { HEIGHT_CM, WEEKLY_KM, WEIGHT_KG, numberInRange, validBirthDate } from "@/lib/onboarding";

type Gender = NonNullable<FitSparkUser["gender"]>;
type Experience = NonNullable<FitSparkUser["fitnessExperience"]>;
type Prefs = NonNullable<FitSparkUser["notificationPrefs"]>;

export const GENDER_LABELS: Record<Gender, string> = {
  male: "Male",
  female: "Female",
  other: "Non-binary",
  prefer_not_to_say: "Prefer not to say",
};

export const EXPERIENCE_LABELS: Record<Experience, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

export const NOTIFICATION_LABELS: Record<keyof Prefs, string> = {
  dailyMotivation: "Daily motivation & streaks",
  weeklySummary: "Weekly progress summary",
  runReminders: "Run reminders & challenges",
};

/** Form state: text inputs hold strings; "" means not set. */
export type ProfileForm = {
  gender: Gender | "";
  dateOfBirth: string;
  height: string;
  weight: string;
  fitnessExperience: Experience | "";
  weeklyDistanceGoalKm: string;
  joinCode: string;
  notificationPrefs: Prefs;
};

export type ProfileFormErrors = Partial<Record<keyof ProfileForm, string>>;

const str = (v: number | undefined) => (v === undefined ? "" : String(v));

export function formFromProfile(p: Partial<FitSparkUser> | null | undefined): ProfileForm {
  return {
    gender: p?.gender ?? "",
    dateOfBirth: p?.dateOfBirth ?? "",
    height: str(p?.height),
    weight: str(p?.weight),
    fitnessExperience: p?.fitnessExperience ?? "",
    weeklyDistanceGoalKm: str(p?.weeklyDistanceGoalKm),
    joinCode: p?.joinCode ?? "",
    notificationPrefs: {
      dailyMotivation: Boolean(p?.notificationPrefs?.dailyMotivation),
      weeklySummary: Boolean(p?.notificationPrefs?.weeklySummary),
      runReminders: Boolean(p?.notificationPrefs?.runReminders),
    },
  };
}

/**
 * Checks the form and builds the profile update. Blank fields become null,
 * which removes them from the profile.
 */
export function validateProfileForm(
  f: ProfileForm,
  today = new Date()
): { update: ProfileUpdate; errors: ProfileFormErrors } {
  const errors: ProfileFormErrors = {};
  const update: ProfileUpdate = {
    gender: f.gender || null,
    fitnessExperience: f.fitnessExperience || null,
    notificationPrefs: { ...f.notificationPrefs },
  };

  if (!f.dateOfBirth) update.dateOfBirth = null;
  else {
    const dob = validBirthDate(f.dateOfBirth, today);
    if (dob) update.dateOfBirth = dob;
    else errors.dateOfBirth = "Enter a real date of birth (you must be at least 13).";
  }

  const numberField = (
    key: "height" | "weight" | "weeklyDistanceGoalKm",
    range: { min: number; max: number },
    message: string,
    round = false
  ) => {
    const raw = f[key].trim();
    if (!raw) {
      update[key] = null;
      return;
    }
    const n = numberInRange(raw, range.min, range.max);
    if (n === undefined) errors[key] = message;
    else update[key] = round ? Math.round(n) : n;
  };
  numberField("height", HEIGHT_CM, `Height must be between ${HEIGHT_CM.min} and ${HEIGHT_CM.max} cm.`);
  numberField("weight", WEIGHT_KG, `Weight must be between ${WEIGHT_KG.min} and ${WEIGHT_KG.max} kg.`);
  numberField(
    "weeklyDistanceGoalKm",
    WEEKLY_KM,
    `Weekly goal must be between ${WEEKLY_KM.min} and ${WEEKLY_KM.max} km.`,
    true
  );

  const code = f.joinCode.trim().toUpperCase();
  if (code.length > 40) errors.joinCode = "Join codes are at most 40 characters.";
  else update.joinCode = code || null;

  return { update, errors };
}

/** Whole years between a YYYY-MM-DD birth date and today. */
export function ageFromBirthDate(dob: string, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let age = today.getFullYear() - y;
  if (today.getMonth() + 1 < mo || (today.getMonth() + 1 === mo && today.getDate() < d)) age--;
  return age;
}
