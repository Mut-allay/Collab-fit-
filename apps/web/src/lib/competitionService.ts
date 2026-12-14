/**
 * Team battles and the corporate hub. Creating and joining run on the backend
 * (api/challenges.js, api/companies.js); scores are computed there and read
 * here straight from Firestore.
 */
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { post } from "@/lib/teamCodeService";

// ─── Team battles ────────────────────────────────────────────────────────────

export type ChallengeMetric = "steps" | "distance" | "calories";

export const METRIC_LABELS: Record<ChallengeMetric, { label: string; unit: string }> = {
  steps: { label: "Steps", unit: "steps" },
  distance: { label: "Distance", unit: "km" },
  calories: { label: "Calories", unit: "kcal" },
};

export interface Standing {
  teamId: string;
  teamName: string;
  total: number;
  memberCount: number;
}

export interface Challenge {
  id: string;
  name: string;
  metric: ChallengeMetric;
  startDate: string;
  endDate: string;
  teamIds: string[];
  standings: Standing[];
  joinCode?: string;
  createdByTeamId?: string;
  winnerTeamId?: string;
}

export type ChallengeStatus = "upcoming" | "live" | "ended";

export function todayLocal(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function challengeStatus(c: Pick<Challenge, "startDate" | "endDate">, today = todayLocal()): ChallengeStatus {
  if (today < c.startDate) return "upcoming";
  if (today > c.endDate) return "ended";
  return "live";
}

/** Whole days from today until `date` (negative when it has passed). */
export function daysUntil(date: string, today = todayLocal()): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

export function formatMetric(value: number, metric: ChallengeMetric): string {
  if (metric === "distance") return `${(value / 1000).toFixed(value < 10_000 ? 1 : 0)} km`;
  return `${Math.round(value).toLocaleString()} ${METRIC_LABELS[metric].unit}`;
}

/** Battles the team takes part in, newest end date first. */
export function subscribeTeamChallenges(
  teamId: string,
  onData: (challenges: Challenge[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(
    collection(db, "challenges"),
    where("teamIds", "array-contains", teamId),
    orderBy("endDate", "desc"),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? "Battle"),
            metric: (["steps", "distance", "calories"].includes(data.metric) ? data.metric : "steps") as ChallengeMetric,
            startDate: String(data.startDate),
            endDate: String(data.endDate),
            teamIds: Array.isArray(data.teamIds) ? data.teamIds : [],
            standings: Array.isArray(data.standings) ? (data.standings as Standing[]) : [],
            joinCode: data.joinCode,
            createdByTeamId: data.createdByTeamId,
            winnerTeamId: data.winnerTeamId,
          };
        })
      ),
    onError
  );
}

export interface NewChallenge {
  name: string;
  metric: ChallengeMetric;
  startDate: string;
  endDate: string;
}

export function createChallenge(idToken: string, input: NewChallenge) {
  return post<{ challengeId: string; code: string; formatted: string }>("/api/challenges", idToken, input);
}

export function joinChallenge(idToken: string, code: string) {
  return post<{ challengeId: string; name: string; alreadyIn: boolean }>("/api/challenges/join", idToken, { code });
}

// ─── Corporate hub ───────────────────────────────────────────────────────────

export interface Company {
  id: string;
  name: string;
  adminIds: string[];
  memberIds: string[];
  joinCode?: string;
}

export interface CompanyMemberRow {
  userId: string;
  displayName: string;
  department: string | null;
  steps: number;
  distanceMeters: number;
  calories: number;
}

export interface DepartmentRow {
  name: string;
  steps: number;
  memberCount: number;
  avgSteps: number;
}

export interface CompanyLeaderboard {
  month: string;
  members: CompanyMemberRow[];
  departments: DepartmentRow[];
  totalSteps: number;
  memberCount: number;
  activeMembers: number;
  avgSteps: number;
}

export interface CorporateRankingRow {
  companyId: string;
  name: string;
  memberCount: number;
  totalSteps: number;
  avgSteps: number;
}

/** "2026-12" for a date (UTC, matching the backend). */
export function monthId(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export function previousMonthId(id: string): string {
  const [y, m] = id.split("-").map(Number) as [number, number];
  return monthId(new Date(Date.UTC(y, m - 2, 1)));
}

export function monthLabel(id: string): string {
  const [y, m] = id.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
}

export function subscribeCompany(
  companyId: string,
  onData: (company: Company | null) => void,
  onError?: (err: Error) => void
) {
  return onSnapshot(
    doc(db, "companies", companyId),
    (snap) => {
      if (!snap.exists()) return onData(null);
      const data = snap.data();
      onData({
        id: snap.id,
        name: String(data.name ?? "Company"),
        adminIds: Array.isArray(data.adminIds) ? data.adminIds : [],
        memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
        joinCode: data.joinCode,
      });
    },
    onError
  );
}

export async function getCompanyLeaderboard(companyId: string, month: string): Promise<CompanyLeaderboard | null> {
  const snap = await getDoc(doc(db, "companies", companyId, "leaderboards", month));
  return snap.exists() ? (snap.data() as CompanyLeaderboard) : null;
}

export async function getCorporateRanking(month: string): Promise<CorporateRankingRow[]> {
  const snap = await getDoc(doc(db, "corporateLeaderboards", month));
  const companies = snap.exists() ? snap.data().companies : null;
  return Array.isArray(companies) ? (companies as CorporateRankingRow[]) : [];
}

export function createCompany(idToken: string, name: string, department?: string) {
  return post<{ companyId: string; name: string; code: string; formatted: string }>("/api/companies", idToken, {
    name,
    department,
  });
}

export function joinCompany(idToken: string, code: string, department?: string) {
  return post<{ companyId: string; name: string; alreadyMember: boolean }>("/api/companies/join", idToken, {
    code,
    department,
  });
}

export function leaveCompany(idToken: string) {
  return post<{ left: string }>("/api/companies/leave", idToken);
}

export function regenerateCompanyCode(idToken: string, companyId: string) {
  return post<{ code: string; formatted: string }>(
    `/api/companies/${encodeURIComponent(companyId)}/join-code`,
    idToken
  );
}
