/**
 * Team join codes. Joining and creating codes run on the backend
 * (api/teamCodes.js) because Firestore rules only let a team's leader edit
 * its member list.
 */

const API_URL = import.meta.env.VITE_API_URL as string;

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{6}$`);

/** "abc-234 " → "ABC234"; null if it can't be a valid code. */
export function normalizeJoinCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  return CODE_PATTERN.test(code) ? code : null;
}

/** "ABC234" → "ABC-234" (how codes are shown and shared). */
export function formatJoinCode(code: string): string {
  return code.length === 6 ? `${code.slice(0, 3)}-${code.slice(3)}` : code;
}

export type JoinResult = { teamId: string; teamName: string; alreadyMember: boolean };

/** POST to the Render backend with the user's Firebase ID token. */
export async function post<T>(path: string, idToken: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error || "Something went wrong. Try again.");
  return data as T;
}

export function joinTeamWithCode(idToken: string, code: string): Promise<JoinResult> {
  return post<JoinResult>("/api/teams/join", idToken, { code });
}

/** Creates or replaces the team's code (leader only). The old code stops working. */
export async function createTeamJoinCode(idToken: string, teamId: string): Promise<string> {
  const { code } = await post<{ code: string }>(
    `/api/teams/${encodeURIComponent(teamId)}/join-code`,
    idToken
  );
  return code;
}
