import { describe, it, expect, beforeEach } from "vitest";
import { isOnboardingComplete, markOnboardingCompleteLocally, onboardingToProfile, postLoginPath } from "./onboarding";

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

describe("onboardingToProfile", () => {
  const today = new Date("2026-12-13T12:00:00Z");

  it("maps every answer onto profile fields", () => {
    const out = onboardingToProfile(
      {
        gender: "non-binary",
        dateOfBirth: "1995-04-02",
        height: "180",
        weight: "75.5",
        fitnessLevel: "intermediate",
        weeklyGoal: 35,
        dailyMotivation: true,
        weeklySummary: false,
        runReminders: true,
        joinCode: "  acme-2026 ",
      },
      today
    );
    expect(out).toEqual({
      onboardingCompleted: true,
      gender: "other",
      dateOfBirth: "1995-04-02",
      height: 180,
      weight: 75.5,
      fitnessExperience: "intermediate",
      weeklyDistanceGoalKm: 35,
      notificationPrefs: { dailyMotivation: true, weeklySummary: false, runReminders: true },
      joinCode: "ACME-2026",
    });
  });

  it("leaves out skipped or nonsensical answers and never writes undefined", () => {
    const out = onboardingToProfile(
      { height: "", weight: "-3", dateOfBirth: "2020-01-01", joinCode: "   " },
      today
    );
    expect(out).not.toHaveProperty("height");
    expect(out).not.toHaveProperty("weight");
    expect(out).not.toHaveProperty("dateOfBirth"); // under 13
    expect(out).not.toHaveProperty("joinCode");
    expect(out).not.toHaveProperty("gender");
    expect(Object.values(out).some((v) => v === undefined)).toBe(false);
  });

  it("saves the slider's default 20 km when it was not moved", () => {
    expect(onboardingToProfile({}, today).weeklyDistanceGoalKm).toBe(20);
  });

  it("saves notification boxes as ticked when they were not touched", () => {
    expect(onboardingToProfile({ weeklySummary: false }, today).notificationPrefs).toEqual({
      dailyMotivation: true,
      weeklySummary: false,
      runReminders: true,
    });
  });

  it("maps 'prefer not to say'", () => {
    expect(onboardingToProfile({ gender: "prefer-not" }, today).gender).toBe("prefer_not_to_say");
  });
});
