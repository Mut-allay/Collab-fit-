import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Check,
  Copy,
  Crown,
  Loader2,
  Plus,
  Swords,
  Timer,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTeam } from "@/hooks/useTeam";
import { JoinTeamCard } from "@/components/teams/JoinTeamCard";
import { formatJoinCode, normalizeJoinCode } from "@/lib/teamCodeService";
import {
  METRIC_LABELS,
  challengeStatus,
  createChallenge,
  daysUntil,
  formatMetric,
  joinChallenge,
  subscribeTeamChallenges,
  todayLocal,
  type Challenge,
  type ChallengeMetric,
} from "@/lib/competitionService";

const fieldClass =
  "w-full bg-surface-container rounded-xl px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 border border-outline-variant/10 focus:outline-none focus:ring-2 focus:ring-primary-container";

export default function ChallengesPage() {
  const { currentUser } = useAuth();
  const { team, isLoading } = useTeam();
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const isLeader = Boolean(team && currentUser && team.leaderId === currentUser.uid);

  useEffect(() => {
    if (!team?.id) return;
    setLoaded(false);
    return subscribeTeamChallenges(
      team.id,
      (list) => {
        setChallenges(list);
        setLoaded(true);
      },
      () => {
        toast.error("Couldn't load your battles.");
        setLoaded(true);
      }
    );
  }, [team?.id]);

  const today = todayLocal();
  const groups = useMemo(() => {
    const live: Challenge[] = [];
    const upcoming: Challenge[] = [];
    const ended: Challenge[] = [];
    for (const c of challenges) {
      const s = challengeStatus(c, today);
      (s === "live" ? live : s === "upcoming" ? upcoming : ended).push(c);
    }
    upcoming.sort((a, b) => a.startDate.localeCompare(b.startDate));
    return { live, upcoming, ended };
  }, [challenges, today]);

  return (
    <div className="min-h-screen bg-background text-on-surface font-body pb-36">
      <header className="sticky top-0 w-full z-40 bg-background/70 backdrop-blur-2xl flex justify-between items-center px-6 h-20 border-b border-outline-variant/10">
        <h1 className="font-headline font-black tracking-tighter uppercase text-2xl italic text-primary-fixed">
          Team Battles
        </h1>
        {team && (
          <Link
            to="/teams"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container-high border border-outline-variant/20 font-label text-[10px] font-bold uppercase tracking-widest text-on-surface-variant hover:text-primary"
          >
            <Users className="w-4 h-4" />
            My team
          </Link>
        )}
      </header>

      <main className="pt-8 px-6 max-w-5xl mx-auto space-y-10">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : !team ? (
          <NoTeam />
        ) : (
          <>
            {/* Team strip + actions */}
            <section className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 shadow-2xl space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-label text-[10px] uppercase tracking-[0.3em] text-primary-container font-black">
                    Your team
                  </p>
                  <h2 className="font-headline font-black text-2xl sm:text-3xl uppercase italic break-words leading-tight">{team.name}</h2>
                  <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
                    {team.memberIds.length} member{team.memberIds.length === 1 ? "" : "s"}
                    {isLeader && " · You lead"}
                  </p>
                </div>
                <Swords className="hidden sm:block w-10 h-10 text-primary-container shrink-0" />
              </div>

              {isLeader ? (
                <div className="grid gap-3 md:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setShowCreate((v) => !v)}
                    className="h-14 rounded-2xl bg-kinetic-gradient text-on-primary-fixed font-headline font-black uppercase tracking-widest inline-flex items-center justify-center gap-2 shadow-xl shadow-primary/20"
                  >
                    <Plus className="w-5 h-5" />
                    Start a battle
                  </button>
                  <JoinBattleForm />
                </div>
              ) : (
                <p className="text-sm text-on-surface-variant">
                  Your team leader starts battles and accepts challenges. Your synced steps count
                  automatically.
                </p>
              )}

              <AnimatePresence>
                {showCreate && isLeader && <CreateBattleForm onDone={() => setShowCreate(false)} />}
              </AnimatePresence>
            </section>

            {!loaded ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : challenges.length === 0 ? (
              <section className="text-center py-12 space-y-3">
                <Trophy className="w-12 h-12 mx-auto text-on-surface-variant/40" />
                <h3 className="font-headline font-black text-xl uppercase italic">No battles yet</h3>
                <p className="text-sm text-on-surface-variant max-w-md mx-auto">
                  {isLeader
                    ? "Start a battle and send the code to another team's leader, or enter a code you were sent."
                    : "Ask your team leader to start a battle against another team."}
                </p>
              </section>
            ) : (
              <>
                {groups.live.length > 0 && (
                  <section className="space-y-6">
                    <SectionTitle kicker="Live combat" title="Active" accent="battles" count={groups.live.length} />
                    {groups.live.map((c, i) => (
                      <BattleCard key={c.id} challenge={c} myTeamId={team.id} index={i + 1} today={today} />
                    ))}
                  </section>
                )}
                {groups.upcoming.length > 0 && (
                  <section className="space-y-6">
                    <SectionTitle kicker="Get ready" title="Upcoming" accent="battles" count={groups.upcoming.length} />
                    {groups.upcoming.map((c, i) => (
                      <BattleCard key={c.id} challenge={c} myTeamId={team.id} index={i + 1} today={today} />
                    ))}
                  </section>
                )}
                {groups.ended.length > 0 && (
                  <section className="space-y-4">
                    <SectionTitle kicker="Hall of fame" title="Finished" accent="battles" count={groups.ended.length} />
                    {groups.ended.map((c) => (
                      <FinishedRow key={c.id} challenge={c} myTeamId={team.id} />
                    ))}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}

function SectionTitle({ kicker, title, accent, count }: { kicker: string; title: string; accent: string; count: number }) {
  return (
    <div className="flex justify-between items-end">
      <div>
        <span className="text-error font-headline font-black text-[10px] tracking-[0.3em] uppercase italic">{kicker}</span>
        <h2 className="text-3xl md:text-4xl font-headline font-black tracking-tight mt-1 italic uppercase">
          {title} <span className="text-primary-fixed">{accent}</span>
        </h2>
      </div>
      <span className="text-on-surface-variant font-black text-[10px] uppercase tracking-[0.2em] mb-1">{count}</span>
    </div>
  );
}

function NoTeam() {
  return (
    <section className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-surface-container-low p-8 border border-outline-variant/10 shadow-2xl">
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/10 rounded-full blur-[100px]" />
        <div className="relative space-y-3">
          <Swords className="w-10 h-10 text-primary-container" />
          <h2 className="font-headline text-4xl font-black uppercase italic leading-[0.9]">
            Battles are <br />
            <span className="text-primary-fixed">team vs team.</span>
          </h2>
          <p className="text-sm text-on-surface-variant max-w-md">
            Join a team with a code from its leader, or start your own team and challenge your friends.
          </p>
          <Link
            to="/teams/create"
            className="inline-flex items-center gap-2 mt-2 bg-kinetic-gradient text-on-primary-fixed px-8 py-4 rounded-xl font-headline font-bold uppercase tracking-widest shadow-xl shadow-primary/20"
          >
            <Plus className="w-5 h-5" />
            Create a team
          </Link>
        </div>
      </div>
      <JoinTeamCard />
    </section>
  );
}

function JoinBattleForm() {
  const { currentUser } = useAuth();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeJoinCode(code);
    if (!clean) return toast.error("Battle codes are 6 letters and numbers, like ABC-234.");
    if (!currentUser) return;
    setBusy(true);
    try {
      const r = await joinChallenge(await currentUser.getIdToken(), clean);
      toast.success(r.alreadyIn ? `You're already in ${r.name}.` : `Your team joined ${r.name}!`);
      setCode("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't join the battle.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="Battle code"
        aria-label="Battle code"
        maxLength={7}
        className={`${fieldClass} min-w-0 h-14 font-headline font-bold tracking-[0.2em] sm:tracking-[0.3em] uppercase placeholder:normal-case placeholder:tracking-normal`}
      />
      <button
        type="submit"
        disabled={busy || !code.trim()}
        className="shrink-0 h-14 px-5 rounded-2xl bg-surface-container-highest text-primary font-headline font-black uppercase tracking-widest disabled:opacity-50 inline-flex items-center gap-2"
      >
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
        Join
      </button>
    </form>
  );
}

function CreateBattleForm({ onDone }: { onDone: () => void }) {
  const { currentUser } = useAuth();
  const today = todayLocal();
  const weekLater = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return todayLocal(d);
  })();
  const [name, setName] = useState("");
  const [metric, setMetric] = useState<ChallengeMetric>("steps");
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(weekLater);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return toast.error("Give the battle a name.");
    if (endDate < startDate) return toast.error("The end date must be after the start date.");
    if (!currentUser) return;
    setBusy(true);
    try {
      const r = await createChallenge(await currentUser.getIdToken(), { name: name.trim(), metric, startDate, endDate });
      setCreated(r.code);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't start the battle.");
    } finally {
      setBusy(false);
    }
  };

  if (created) {
    return (
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-primary-container/10 border border-primary-container/30 p-5 space-y-3"
      >
        <p className="font-headline font-black uppercase text-primary">Battle started!</p>
        <p className="text-sm text-on-surface-variant">
          Send this code to the leaders of the teams you want to take on. They enter it here to join.
        </p>
        <CodeChip code={created} />
        <button type="button" onClick={onDone} className="text-xs font-bold uppercase tracking-widest text-on-surface-variant">
          Done
        </button>
      </motion.div>
    );
  }

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="rounded-2xl bg-surface-container p-5 space-y-4 border border-outline-variant/10"
    >
      <div className="flex justify-between items-center">
        <p className="font-headline font-black text-xs uppercase tracking-widest text-primary">New battle</p>
        <button type="button" onClick={onDone} aria-label="Close" className="text-on-surface-variant">
          <X className="w-4 h-4" />
        </button>
      </div>
      <input
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        placeholder="Name, e.g. December Step Showdown"
        aria-label="Battle name"
        className={fieldClass}
      />
      <div>
        <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mb-2">Win by most</p>
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(METRIC_LABELS) as ChallengeMetric[]).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={metric === m}
              onClick={() => setMetric(m)}
              className={`h-11 rounded-xl text-xs font-black uppercase tracking-widest border transition-colors ${
                metric === m
                  ? "bg-primary-container text-on-primary-container border-transparent"
                  : "bg-surface-container-high border-outline-variant/20 text-on-surface-variant"
              }`}
            >
              {METRIC_LABELS[m].label}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="space-y-1">
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Starts</span>
          <input type="date" value={startDate} min={today} onChange={(e) => setStartDate(e.target.value)} className={fieldClass} />
        </label>
        <label className="space-y-1">
          <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">Ends</span>
          <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} className={fieldClass} />
        </label>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="w-full h-12 rounded-xl bg-kinetic-gradient text-on-primary-fixed font-headline font-black uppercase tracking-widest disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Start battle
      </button>
    </motion.form>
  );
}

function CodeChip({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const formatted = formatJoinCode(code);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(formatted);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          toast.error("Couldn't copy. Write the code down instead.");
        }
      }}
      className="inline-flex items-center gap-3 px-4 py-2 rounded-xl bg-surface-container-highest border border-outline-variant/20"
      aria-label={`Copy battle code ${formatted}`}
    >
      <span className="font-headline font-black tracking-[0.3em] text-lg text-primary">{formatted}</span>
      {copied ? <Check className="w-4 h-4 text-primary" /> : <Copy className="w-4 h-4 text-on-surface-variant" />}
    </button>
  );
}

function timeLabel(c: Challenge, today: string): string {
  const status = challengeStatus(c, today);
  if (status === "upcoming") {
    const n = daysUntil(c.startDate, today);
    return n === 1 ? "Starts tomorrow" : `Starts in ${n} days`;
  }
  const left = daysUntil(c.endDate, today);
  if (left === 0) return "Last day";
  return `${left + 1} days left`;
}

function BattleCard({ challenge: c, myTeamId, index, today }: { challenge: Challenge; myTeamId: string; index: number; today: string }) {
  const standings = c.standings.length
    ? c.standings
    : c.teamIds.map((teamId) => ({ teamId, teamName: "Team", total: 0, memberCount: 0 }));
  const top = Math.max(1, ...standings.map((s) => s.total));
  const sum = standings.reduce((n, s) => n + s.total, 0);
  const waiting = standings.length < 2;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative bg-surface-container-highest/40 backdrop-blur-3xl rounded-[2.5rem] p-6 md:p-10 overflow-hidden shadow-2xl border border-outline-variant/10"
    >
      <div className="absolute -right-6 -bottom-12 text-[12rem] font-headline font-black text-on-surface-variant/5 pointer-events-none select-none italic leading-none">
        {String(index).padStart(2, "0")}
      </div>

      <div className="relative space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-label text-[10px] uppercase tracking-[0.3em] text-primary-container font-black">
              Most {METRIC_LABELS[c.metric].label.toLowerCase()} wins
            </p>
            <h3 className="font-headline font-black text-2xl md:text-3xl uppercase italic break-words">{c.name}</h3>
          </div>
          <div className="flex items-center gap-2 bg-surface-container-highest px-4 py-2 rounded-full border border-outline-variant/20 shrink-0">
            <Timer className="w-4 h-4 text-error animate-pulse" />
            <span className="font-label text-xs font-black tracking-widest uppercase">{timeLabel(c, today)}</span>
          </div>
        </div>

        {standings.length === 2 ? (
          <HeadToHead a={standings[0]!} b={standings[1]!} metric={c.metric} myTeamId={myTeamId} sum={sum} />
        ) : (
          <div className="space-y-4">
            {standings.map((s, i) => (
              <div key={s.teamId} className="space-y-2">
                <div className="flex justify-between items-end gap-3">
                  <p className={`font-headline font-black uppercase italic truncate ${s.teamId === myTeamId ? "text-primary-fixed" : ""}`}>
                    <span className="text-on-surface-variant/50 mr-2">{i + 1}</span>
                    {s.teamName}
                    {s.teamId === myTeamId && <span className="ml-2 text-[10px] tracking-widest">(you)</span>}
                  </p>
                  <p className="font-headline font-black italic shrink-0">{formatMetric(s.total, c.metric)}</p>
                </div>
                <div className="h-3 w-full bg-surface-container-highest rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(s.total / top) * 100}%` }}
                    className={`h-full ${i === 0 ? "bg-kinetic-gradient" : "bg-surface-variant"}`}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {(waiting || c.joinCode) && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-outline-variant/10">
            <p className="text-xs text-on-surface-variant flex-1 min-w-[12rem]">
              {waiting
                ? "Waiting for a rival. Send this code to another team's leader:"
                : "More teams can join with this code:"}
            </p>
            {c.joinCode && <CodeChip code={c.joinCode} />}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function HeadToHead({
  a,
  b,
  metric,
  myTeamId,
  sum,
}: {
  a: Challenge["standings"][number];
  b: Challenge["standings"][number];
  metric: ChallengeMetric;
  myTeamId: string;
  sum: number;
}) {
  const share = sum > 0 ? Math.round((a.total / sum) * 100) : 50;
  const Side = ({ s, lead }: { s: typeof a; lead: boolean }) => (
    <div className="flex flex-col items-center text-center space-y-3 min-w-0 flex-1">
      <div
        className={`w-20 h-20 md:w-24 md:h-24 rounded-full p-1.5 ${
          lead ? "bg-kinetic-gradient shadow-[0_0_30px_rgba(202,253,0,0.3)]" : "bg-surface-variant"
        }`}
      >
        <div className="w-full h-full rounded-full bg-surface flex items-center justify-center font-headline font-black text-2xl uppercase">
          {s.teamName.slice(0, 2)}
        </div>
      </div>
      <div className="min-w-0 max-w-full">
        <h4 className="font-headline font-black text-base md:text-lg uppercase italic break-words leading-tight">
          {s.teamName}
        </h4>
        {s.teamId === myTeamId && (
          <p className="text-[10px] font-black uppercase tracking-widest text-primary-container">Your team</p>
        )}
        <p className={`font-black text-[11px] uppercase tracking-[0.2em] mt-1 ${lead ? "text-primary-fixed" : "text-on-surface-variant"}`}>
          {formatMetric(s.total, metric)}
        </p>
      </div>
    </div>
  );
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Side s={a} lead={a.total > b.total} />
        <div className="text-4xl md:text-6xl font-headline font-black italic text-on-surface-variant/20 select-none shrink-0">VS</div>
        <Side s={b} lead={b.total > a.total} />
      </div>
      <div className="space-y-2">
        <div className="flex justify-between font-label text-[10px] font-black uppercase tracking-[0.3em] text-on-surface-variant">
          <span className={a.total >= b.total ? "text-primary-fixed" : ""}>{share}%</span>
          <span className={b.total > a.total ? "text-primary-fixed" : ""}>{100 - share}%</span>
        </div>
        <div className="h-4 w-full bg-surface-container-highest rounded-full overflow-hidden flex">
          <motion.div initial={{ width: 0 }} animate={{ width: `${share}%` }} className="h-full bg-kinetic-gradient" />
        </div>
      </div>
    </div>
  );
}

function FinishedRow({ challenge: c, myTeamId }: { challenge: Challenge; myTeamId: string }) {
  const winner = c.standings[0];
  const won = winner?.teamId === myTeamId && (winner?.total ?? 0) > 0;
  return (
    <div className="flex items-center justify-between gap-4 p-5 bg-surface-container-low rounded-3xl border border-outline-variant/10">
      <div className="flex items-center gap-4 min-w-0">
        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${won ? "bg-kinetic-gradient text-on-primary-fixed" : "bg-surface-container-highest text-on-surface-variant"}`}>
          {won ? <Crown className="w-5 h-5" /> : <Trophy className="w-5 h-5" />}
        </div>
        <div className="min-w-0">
          <h4 className="font-headline font-black uppercase italic truncate">{c.name}</h4>
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
            {winner ? `Winner: ${winner.teamName}` : "No result"} · ended {c.endDate}
          </p>
        </div>
      </div>
      {winner && <p className="font-headline font-black italic text-sm shrink-0">{formatMetric(winner.total, c.metric)}</p>}
    </div>
  );
}
