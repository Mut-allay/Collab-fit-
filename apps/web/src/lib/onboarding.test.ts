import { describe, it, expect, beforeEach } from "vitest";
import { isOnboardingComplete, markOnboardingCompleteLocally, postLoginPath } from "./onboarding";

describe("onboarding", () => {
  beforeEach(() => window.localStorage.clear());

  it("uses the profile flag on any device", () => {
    expect(isOnboardingComplete({ onboardingCompleted: true })).toBe(true);
    expect(postLoginPath({ onboardingCompleted: true })).toBe("/dashboard");
  });

  it("sends new users to onboarding", () => {
    expect(postLoginPath({ onboardingCompleted: false })).toBe("/onboarding");
    expect(postLoginPath(null)).toBe("/onboarding");
  });

  it("still honours the older browser-only flag", () => {
    markOnboardingCompleteLocally();
    expect(isOnboardingComplete(null)).toBe(true);
  });
});
