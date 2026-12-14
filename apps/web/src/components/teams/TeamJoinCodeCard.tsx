import { useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { createTeamJoinCode, formatJoinCode } from "@/lib/teamCodeService";
import type { Team } from "@fitspark/shared";

/** Shows the team's join code; the leader can create or replace it. */
export function TeamJoinCodeCard({ team }: { team: Team }) {
  const { currentUser } = useAuth();
  const [code, setCode] = useState<string | null>(team.joinCode ?? null);
  const [busy, setBusy] = useState(false);
  const isLeader = currentUser?.uid === team.leaderId;

  if (!code && !isLeader) return null;

  const handleCreate = async () => {
    if (!currentUser) return;
    if (code && !window.confirm("Make a new code? The current code will stop working.")) return;
    setBusy(true);
    try {
      const idToken = await currentUser.getIdToken();
      setCode(await createTeamJoinCode(idToken, team.id));
      toast.success(code ? "New code ready. The old one no longer works." : "Join code ready to share.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create a code. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(formatJoinCode(code));
      toast.success("Code copied.");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it instead.");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRound className="h-5 w-5" />
          Join Code
        </CardTitle>
        <CardDescription>
          {code
            ? "Share this code so friends can join the team."
            : "Create a code that friends can enter to join your team."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {code && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-container px-4 py-3">
            <span className="font-mono text-2xl font-bold tracking-[0.25em] text-primary select-all" aria-label="Team join code">
              {formatJoinCode(code)}
            </span>
            <Button variant="outline" size="sm" onClick={handleCopy}>
              <Copy className="mr-2 h-4 w-4" />
              Copy
            </Button>
          </div>
        )}
        {isLeader && (
          <Button variant={code ? "outline" : "default"} className="w-full" onClick={handleCreate} disabled={busy}>
            <RefreshCw className={`mr-2 h-4 w-4 ${busy ? "animate-spin" : ""}`} />
            {busy ? "Working…" : code ? "Make a New Code" : "Create Join Code"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
