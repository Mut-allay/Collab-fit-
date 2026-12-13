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
