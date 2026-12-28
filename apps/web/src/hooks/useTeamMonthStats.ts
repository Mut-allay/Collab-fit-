import { useMonthlyLeaderboardQuery } from "@/hooks/useMonthlyLeaderboardQuery";
import type { TeamLeaderboardEntry } from "@fitspark/shared";

/**
 * This month's totals for a team, with each member's name and share. They come
 * from the pre-computed leaderboard: teammates' profiles are private, and the
 * team document holds no live totals. Null until the team is first ranked.
 */
export function useTeamMonthStats(teamId: string): TeamLeaderboardEntry | null {
  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const { data } = useMonthlyLeaderboardQuery(month, now.getFullYear());
  return data?.teams.find((t) => t.teamId === teamId) ?? null;
}
