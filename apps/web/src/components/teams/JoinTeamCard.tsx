import { useState } from "react";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { formatJoinCode, joinTeamWithCode, normalizeJoinCode } from "@/lib/teamCodeService";

/** Lets someone without a team join one by typing its code. */
export function JoinTeamCard() {
  const { currentUser, userProfile } = useAuth();
  // Prefill a code typed during onboarding that hasn't been used yet.
  const [code, setCode] = useState(() => {
    const saved = userProfile?.joinCode ? normalizeJoinCode(userProfile.joinCode) : null;
    return saved ? formatJoinCode(saved) : "";
  });
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const normalized = normalizeJoinCode(code);
    if (!normalized) {
      setError("Join codes are 6 letters and numbers, like ABC-234.");
      return;
    }
    setError(null);
    setJoining(true);
    try {
      const idToken = await currentUser.getIdToken();
      const { teamName } = await joinTeamWithCode(idToken, normalized);
      toast.success(`You've joined ${teamName}!`);
      // useTeam picks up the new teamId from the profile and shows the team.
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't join. Try again.");
    } finally {
      setJoining(false);
    }
  };

  return (
    <Card className="hover:shadow-lg transition-shadow">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          Join with a Code
        </CardTitle>
        <CardDescription>Got a code from a team leader? Enter it to join their team.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <label htmlFor="join-code" className="sr-only">
            Join code
          </label>
          <input
            id="join-code"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC-234"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={9}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "join-code-error" : undefined}
            className="w-full rounded-xl border border-outline-variant/10 bg-surface-container px-4 py-3 text-lg font-mono tracking-[0.3em] text-on-surface uppercase placeholder:normal-case placeholder:tracking-normal placeholder:text-on-surface-variant/50 focus:outline-none focus:ring-2 focus:ring-primary-container"
          />
          {error && (
            <p id="join-code-error" role="alert" className="text-sm text-error">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={joining || !code.trim()}>
            {joining ? "Joining…" : "Join Team"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
