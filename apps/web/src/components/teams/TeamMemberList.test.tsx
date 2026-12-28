import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Team } from "@fitspark/shared";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ currentUser: { uid: "me" }, userProfile: { displayName: "Ann Lee" } }),
}));
vi.mock("@/hooks/useTeam", () => ({ useTeam: () => ({ removeMember: vi.fn(), isLoading: false }) }));
vi.mock("@/hooks/useTeamMonthStats", () => ({
  useTeamMonthStats: () => ({
    members: [{ userId: "bo", displayName: "Bo Diaz", steps: 1234, calories: 56 }],
  }),
}));

import { TeamMemberList } from "./TeamMemberList";

describe("TeamMemberList", () => {
  it("lists every member, using leaderboard names and totals for teammates", () => {
    const team = { id: "t1", leaderId: "me", memberIds: ["me", "bo", "new"] } as Team;
    render(<TeamMemberList team={team} />);
    expect(screen.getByText("3 members")).toBeInTheDocument();
    expect(screen.getByText("Ann Lee")).toBeInTheDocument();
    expect(screen.getByText("Bo Diaz")).toBeInTheDocument();
    expect(screen.getByText(/1,234 steps/)).toBeInTheDocument();
    expect(screen.getByText("New teammate")).toBeInTheDocument();
  });
});
