import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const join = vi.fn();
vi.mock("@/lib/teamCodeService", async (orig) => ({
  ...(await orig<typeof import("@/lib/teamCodeService")>()),
  joinTeamWithCode: (...args: unknown[]) => join(...args),
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    currentUser: { getIdToken: async () => "tok" },
    userProfile: { joinCode: "abc234" },
  }),
}));
const success = vi.fn();
vi.mock("sonner", () => ({ toast: { success: (m: string) => success(m), error: vi.fn() } }));

import { JoinTeamCard } from "./JoinTeamCard";

describe("JoinTeamCard", () => {
  beforeEach(() => vi.clearAllMocks());

  it("prefills a code saved during onboarding", () => {
    render(<JoinTeamCard />);
    expect(screen.getByLabelText("Join code")).toHaveValue("ABC-234");
  });

  it("checks the format before calling the server", async () => {
    render(<JoinTeamCard />);
    fireEvent.change(screen.getByLabelText("Join code"), { target: { value: "xyz" } });
    fireEvent.click(screen.getByRole("button", { name: "Join Team" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/6 letters and numbers/);
    expect(join).not.toHaveBeenCalled();
  });

  it("joins and shows the server's error when it fails", async () => {
    join.mockRejectedValueOnce(new Error("No team uses that code."));
    render(<JoinTeamCard />);
    fireEvent.click(screen.getByRole("button", { name: "Join Team" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("No team uses that code.");
    expect(join).toHaveBeenCalledWith("tok", "ABC234");

    join.mockResolvedValueOnce({ teamId: "t1", teamName: "Runners", alreadyMember: false });
    fireEvent.click(screen.getByRole("button", { name: "Join Team" }));
    await waitFor(() => expect(success).toHaveBeenCalledWith("You've joined Runners!"));
  });
});
