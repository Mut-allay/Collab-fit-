import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const updateUserProfile = vi.fn().mockResolvedValue(undefined);
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    userProfile: {
      uid: "u1",
      gender: "male",
      height: 180,
      weeklyDistanceGoalKm: 25,
      notificationPrefs: { dailyMotivation: true, weeklySummary: false, runReminders: false },
    },
    updateUserProfile,
  }),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import ProfileDetailsCard from "./ProfileDetailsCard";

describe("ProfileDetailsCard", () => {
  it("shows saved answers and placeholders for missing ones", () => {
    render(<ProfileDetailsCard />);
    expect(screen.getByText("Male")).toBeInTheDocument();
    expect(screen.getByText("180 cm")).toBeInTheDocument();
    expect(screen.getByText("25 km")).toBeInTheDocument();
    expect(screen.getByText("Daily motivation & streaks")).toBeInTheDocument();
    expect(screen.getAllByText("Not set").length).toBeGreaterThan(0);
  });

  it("blocks saving an invalid height and saves a valid edit", async () => {
    render(<ProfileDetailsCard />);
    fireEvent.click(screen.getByRole("button", { name: /edit details/i }));

    const height = screen.getByLabelText("Height (cm)");
    fireEvent.change(height, { target: { value: "5" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Height must be between/)).toBeInTheDocument();
    expect(updateUserProfile).not.toHaveBeenCalled();

    fireEvent.change(height, { target: { value: "182" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(updateUserProfile).toHaveBeenCalledTimes(1));
    expect(updateUserProfile.mock.calls[0]?.[0]).toMatchObject({ height: 182, gender: "male", weight: null });
  });
});
