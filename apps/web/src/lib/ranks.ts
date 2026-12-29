import { post } from "@/lib/teamCodeService";

export type RankMetric = "steps" | "calories";

export type RankRow = { rank: number; name: string; score: number; me: boolean };

/** One table, from the caller's point of view (see api/ranks.js). */
export type Board = {
  /** null until they have a score this month. */
  rank: number | null;
  of: number;
  score: number;
  /** Who to overtake next, and by how much. */
  ahead: { name: string; gap: number } | null;
  rows: RankRow[];
};

export type Ranks = {
  month: string;
  updatedAt: number;
  everyone: Board;
  team: (Board & { name: string }) | null;
  company: (Board & { name: string }) | null;
  teams: Board;
  companies: Board;
};

export const getRanks = (idToken: string, metric: RankMetric) =>
  post<Ranks>("/api/ranks/me", idToken, { metric });
