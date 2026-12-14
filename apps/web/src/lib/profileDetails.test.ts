import { describe, it, expect } from "vitest";
import { ageFromBirthDate, formFromProfile, validateProfileForm } from "./profileDetails";

const today = new Date("2026-12-14T12:00:00");

describe("profile details form", () => {
  it("round-trips a saved profile without changes", () => {
    const profile = {
      gender: "female" as const,
      dateOfBirth: "1990-06-01",
      height: 168,
      weight: 61.5,
      fitnessExperience: "advanced" as const,
      weeklyDistanceGoalKm: 40,
      joinCode: "ACME-2026",
      notificationPrefs: { dailyMotivation: true, weeklySummary: false, runReminders: true },
    };
    const { update, errors } = validateProfileForm(formFromProfile(profile), today);
    expect(errors).toEqual({});
    expect(update).toEqual(profile);
  });

  it("turns blank fields into null so they are removed", () => {
    const { update, errors } = validateProfileForm(formFromProfile({}), today);
    expect(errors).toEqual({});
    expect(update).toMatchObject({
      gender: null,
      dateOfBirth: null,
      height: null,
      weight: null,
      fitnessExperience: null,
      weeklyDistanceGoalKm: null,
      joinCode: null,
    });
  });

  it("reports out-of-range values and does not include them", () => {
    const form = { ...formFromProfile({}), height: "3", weight: "abc", weeklyDistanceGoalKm: "0", dateOfBirth: "2020-01-01" };
    const { update, errors } = validateProfileForm(form, today);
    expect(Object.keys(errors).sort()).toEqual(["dateOfBirth", "height", "weeklyDistanceGoalKm", "weight"]);
    expect(update).not.toHaveProperty("height");
    expect(update).not.toHaveProperty("dateOfBirth");
  });

  it("normalises the join code", () => {
    const { update } = validateProfileForm({ ...formFromProfile({}), joinCode: " team-7 " }, today);
    expect(update.joinCode).toBe("TEAM-7");
  });

  it("works out age from the birth date", () => {
    expect(ageFromBirthDate("1990-12-14", today)).toBe(36);
    expect(ageFromBirthDate("1990-12-15", today)).toBe(35);
    expect(ageFromBirthDate("nope", today)).toBeNull();
  });
});
