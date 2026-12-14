import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Briefcase,
  Building2,
  Check,
  Copy,
  Crown,
  Loader2,
  LogOut,
  QrCode,
  RefreshCw,
  Swords,
  Trophy,
  Users,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { formatJoinCode, normalizeJoinCode } from "@/lib/teamCodeService";
import {
  createCompany,
  getCompanyLeaderboard,
  getCorporateRanking,
  joinCompany,
  leaveCompany,
  monthId,
  monthLabel,
  previousMonthId,
  regenerateCompanyCode,
  subscribeCompany,
  type Company,
  type CorporateRankingRow,
} from "@/lib/competitionService";

const fieldClass =
  "w-full bg-surface-container rounded-xl px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 border border-outline-variant/10 focus:outline-none focus:ring-2 focus:ring-primary-container";
const kicker = "font-label text-[10px] uppercase tracking-[0.3em] font-black";

export default function CorporatePage() {
  const { userProfile } = useAuth();
  const companyId = userProfile?.companyId;
  const [company, setCompany] = useState<Company | null | undefined>(companyId ? undefined : null);

  useEffect(() => {
    if (!companyId) {
      setCompany(null);
      return;
    }
    setCompany(undefined);
    return subscribeCompany(companyId, setCompany, () => setCompany(null));
  }, [companyId]);

  const month = monthId();
  const { data: ranking = [] } = useQuery({
    queryKey: ["corporateRanking", month],
    queryFn: () => getCorporateRanking(month),
    staleTime: 5 * 60_000,
  });

  return (
    <div className="min-h-screen bg-background text-on-surface font-body pb-36">
      <header className="sticky top-0 w-full z-40 bg-background/70 backdrop-blur-2xl flex justify-between items-center px-6 h-20 border-b border-outline-variant/10">
        <h1 className="font-headline font-black tracking-tighter uppercase text-2xl italic text-primary-fixed">
          Corporate Hub
        </h1>
        <Briefcase className="w-6 h-6 text-primary-fixed" />
      </header>

      <main className="pt-8 px-6 max-w-5xl mx-auto space-y-10">
        {company === undefined ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : company ? (
          <CompanyView company={company} month={month} ranking={ranking} />
        ) : (
          <NoCompany ranking={ranking} />
        )}
      </main>
    </div>
  );
}

// ─── Not in a company ────────────────────────────────────────────────────────

function NoCompany({ ranking }: { ranking: CorporateRankingRow[] }) {
  return (
    <>
      <section className="relative overflow-hidden rounded-3xl bg-surface-container-low p-8 border border-outline-variant/10 shadow-2xl">
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/10 rounded-full blur-[100px]" />
        <div className="relative space-y-4 max-w-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-highest border border-outline-variant/20">
            <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />
            <span className={`${kicker} text-primary-container`}>Company competitions</span>
          </div>
          <h2 className="font-headline text-4xl md:text-5xl font-black tracking-tight leading-[0.9] uppercase italic">
            Get your whole <br />
            <span className="text-primary-fixed">company moving.</span>
          </h2>
          <p className="text-on-surface-variant text-sm leading-relaxed">
            Colleagues and departments compete on your company leaderboard every month, and your
            company takes on others by average steps per employee.
          </p>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <JoinCompanyCard />
        <CreateCompanyCard />
      </div>

      {ranking.length > 0 && <CorporateRanking ranking={ranking} />}
    </>
  );
}

function useRefreshProfile() {
  const { updateUserProfile } = useAuth();
  return () => updateUserProfile({}).catch(() => {});
}

function JoinCompanyCard() {
  const { currentUser } = useAuth();
  const refresh = useRefreshProfile();
  const [code, setCode] = useState("");
  const [department, setDepartment] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = normalizeJoinCode(code);
    if (!clean) return toast.error("Company codes are 6 letters and numbers, like ABC-234.");
    if (!currentUser) return;
    setBusy(true);
    try {
      const r = await joinCompany(await currentUser.getIdToken(), clean, department.trim() || undefined);
      toast.success(`Welcome to ${r.name}!`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't join the company.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-surface-container rounded-3xl p-6 border-l-4 border-primary-container shadow-2xl space-y-4">
      <div className="flex items-center gap-3">
        <QrCode className="w-6 h-6 text-primary-container" />
        <h3 className="font-headline font-black text-xl uppercase italic">Join with code</h3>
      </div>
      <p className="text-sm text-on-surface-variant">Get the code from your HR or wellness lead.</p>
      <input
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
        placeholder="Company code"
        aria-label="Company code"
        maxLength={7}
        className={`${fieldClass} font-headline font-bold tracking-[0.3em] placeholder:tracking-normal`}
      />
      <input
        value={department}
        maxLength={40}
        onChange={(e) => setDepartment(e.target.value)}
        placeholder="Your department (optional), e.g. Finance"
        aria-label="Department"
        className={fieldClass}
      />
      <button
        type="submit"
        disabled={busy || !code.trim()}
        className="w-full h-12 rounded-xl bg-kinetic-gradient text-on-primary-fixed font-headline font-black uppercase tracking-widest disabled:opacity-50 inline-flex items-center justify-center gap-2"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Join company
      </button>
    </form>
  );
}

function CreateCompanyCard() {
  const { currentUser } = useAuth();
  const refresh = useRefreshProfile();
  const [name, setName] = useState("");
  const [department, setDepartment] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return toast.error("Enter your company name.");
    if (!currentUser) return;
    setBusy(true);
    try {
      const r = await createCompany(await currentUser.getIdToken(), name.trim(), department.trim() || undefined);
      toast.success(`${r.name} is set up. Share code ${r.formatted} with your colleagues.`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't set up the company.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-surface-container rounded-3xl p-6 border border-outline-variant/10 shadow-2xl space-y-4">
      <div className="flex items-center gap-3">
        <Building2 className="w-6 h-6 text-secondary" />
        <h3 className="font-headline font-black text-xl uppercase italic">Set up your company</h3>
      </div>
      <p className="text-sm text-on-surface-variant">You'll be the admin and get a code to share.</p>
      <input
        value={name}
        maxLength={60}
        onChange={(e) => setName(e.target.value)}
        placeholder="Company name"
        aria-label="Company name"
        className={fieldClass}
      />
      <input
        value={department}
        maxLength={40}
        onChange={(e) => setDepartment(e.target.value)}
        placeholder="Your department (optional)"
        aria-label="Your department"
        className={fieldClass}
      />
      <button
        type="submit"
        disabled={busy}
        className="w-full h-12 rounded-xl bg-surface-container-highest text-primary font-headline font-black uppercase tracking-widest disabled:opacity-50 inline-flex items-center justify-center gap-2"
      >
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        Create company
      </button>
    </form>
  );
}

// ─── In a company ────────────────────────────────────────────────────────────

function CompanyView({ company, month, ranking }: { company: Company; month: string; ranking: CorporateRankingRow[] }) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid ?? "";
  const isAdmin = company.adminIds.includes(uid);
  const lastMonth = previousMonthId(month);

  const { data: board, isLoading } = useQuery({
    queryKey: ["companyLeaderboard", company.id, month],
    queryFn: () => getCompanyLeaderboard(company.id, month),
    staleTime: 60_000,
  });
  const { data: previous } = useQuery({
    queryKey: ["companyLeaderboard", company.id, lastMonth],
    queryFn: () => getCompanyLeaderboard(company.id, lastMonth),
    staleTime: 60 * 60_000,
  });

  const [showAll, setShowAll] = useState(false);
  const members = board?.members ?? [];
  const leader = members[0] && members[0].steps > 0 ? members[0] : null;
  const lastWinner = previous?.members?.[0] && previous.members[0].steps > 0 ? previous.members[0] : null;
  const myRank = members.findIndex((m) => m.userId === uid);
  const activePct = board && board.memberCount > 0 ? Math.round((board.activeMembers / board.memberCount) * 100) : 0;
  const shown = showAll ? members : members.slice(0, 10);

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-surface-container-low p-8 border border-outline-variant/10 shadow-2xl flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-primary/10 rounded-full blur-[100px]" />
        <div className="relative space-y-3 min-w-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-highest border border-outline-variant/20">
            <span className="w-2 h-2 rounded-full bg-primary-container animate-pulse" />
            <span className={`${kicker} text-primary-container`}>{company.name} official hub</span>
          </div>
          <h2 className="font-headline text-4xl md:text-5xl font-black tracking-tight leading-[0.9] uppercase italic break-words">
            {company.name}
          </h2>
          <p className="text-on-surface-variant text-sm">
            {company.memberIds.length} colleague{company.memberIds.length === 1 ? "" : "s"} competing in {monthLabel(month)}
            {myRank >= 0 && ` · you're #${myRank + 1}`}
          </p>
        </div>
        <CompanyCode company={company} isAdmin={isAdmin} />
      </section>

      {/* Bento */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-7 bg-surface-container rounded-3xl p-8 shadow-2xl border border-outline-variant/5 relative overflow-hidden">
          <div className="absolute -bottom-10 -right-6 font-headline text-[110px] font-black text-on-surface-variant/5 pointer-events-none italic select-none">
            LEAD
          </div>
          <div className="relative space-y-6">
            <div className="flex justify-between items-start">
              <div>
                <p className={`${kicker} text-on-surface-variant`}>{monthLabel(month)} leader</p>
                <h3 className="font-headline text-3xl font-black uppercase italic mt-2">
                  {leader ? leader.displayName : "Up for grabs"}
                </h3>
                {leader?.department && (
                  <p className="font-label text-[10px] uppercase tracking-widest text-primary-container font-black mt-1">
                    {leader.department}
                  </p>
                )}
              </div>
              <Crown className="w-8 h-8 text-primary-container" />
            </div>
            <p className="font-headline text-5xl font-black italic text-primary-fixed">
              {leader ? leader.steps.toLocaleString() : "0"}
              <span className="text-sm text-on-surface-variant ml-2 not-italic">steps</span>
            </p>
            {lastWinner && (
              <p className="text-sm text-on-surface-variant">
                <Trophy className="inline w-4 h-4 text-secondary mr-1 -mt-0.5" />
                {monthLabel(lastMonth)} winner: <span className="text-on-surface font-bold">{lastWinner.displayName}</span> with{" "}
                {lastWinner.steps.toLocaleString()} steps
              </p>
            )}
          </div>
        </div>

        <div className="md:col-span-5 bg-surface-container rounded-3xl p-8 flex flex-col justify-between border-l-4 border-primary-container shadow-2xl">
          <div>
            <p className={`${kicker} text-on-surface-variant mb-4`}>Company energy</p>
            <div className="flex items-end gap-2">
              <span className="font-headline text-7xl font-black italic text-primary-fixed leading-none">{activePct}</span>
              <span className="font-headline text-2xl font-black mb-2">%</span>
            </div>
            <p className="font-label text-[10px] uppercase font-black text-on-surface-variant tracking-wider mt-2">
              of colleagues active this month
            </p>
          </div>
          <div className="mt-8 grid grid-cols-2 gap-4">
            <div>
              <p className="font-headline font-black text-xl">{(board?.avgSteps ?? 0).toLocaleString()}</p>
              <p className="text-[10px] uppercase tracking-widest text-on-surface-variant">avg steps</p>
            </div>
            <div>
              <p className="font-headline font-black text-xl">{(board?.totalSteps ?? 0).toLocaleString()}</p>
              <p className="text-[10px] uppercase tracking-widest text-on-surface-variant">total steps</p>
            </div>
          </div>
        </div>
      </div>

      {ranking.length > 0 && <CorporateRanking ranking={ranking} myCompanyId={company.id} />}

      {board && board.departments.length > 0 && (
        <section className="space-y-6">
          <div>
            <h2 className="font-headline text-3xl font-black uppercase tracking-tight italic">
              Department <span className="text-primary-fixed">battle</span>
            </h2>
            <p className={`${kicker} text-on-surface-variant mt-1`}>Ranked by average steps per person</p>
          </div>
          <div className="space-y-4">
            {board.departments.map((d, i) => {
              const top = board.departments[0]?.avgSteps || 1;
              return (
                <div key={d.name} className="space-y-2">
                  <div className="flex justify-between items-end gap-3">
                    <p className="font-headline font-black uppercase italic truncate">
                      <span className="text-on-surface-variant/50 mr-2">{i + 1}</span>
                      {d.name}
                      <span className="ml-2 text-[10px] tracking-widest text-on-surface-variant not-italic">{d.memberCount} people</span>
                    </p>
                    <p className="font-headline font-black italic shrink-0">{d.avgSteps.toLocaleString()}</p>
                  </div>
                  <div className="h-3 w-full bg-surface-container-highest rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(d.avgSteps / top) * 100}%` }}
                      className={`h-full ${i === 0 ? "bg-kinetic-gradient" : "bg-surface-variant"}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Colleague leaderboard */}
      <section className="space-y-6">
        <div>
          <h2 className="font-headline text-3xl md:text-4xl font-black uppercase tracking-tight italic">
            Colleague <span className="text-primary-fixed">leaderboard</span>
          </h2>
          <p className={`${kicker} text-on-surface-variant mt-1`}>{monthLabel(month)} · steps</p>
        </div>
        <div className="bg-surface-container-low rounded-[2rem] overflow-hidden shadow-2xl border border-outline-variant/10">
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : members.length === 0 ? (
            <p className="p-8 text-sm text-on-surface-variant">
              The leaderboard updates a few times a day from everyone's synced steps. Check back soon — and
              make sure Google Health is connected on your Home tab.
            </p>
          ) : (
            <>
              <div className="divide-y divide-outline-variant/5">
                {shown.map((m, i) => {
                  const me = m.userId === uid;
                  return (
                    <div key={m.userId} className={`flex items-center gap-4 px-5 md:px-8 py-4 ${me ? "bg-primary-container/5" : ""}`}>
                      <span className={`w-8 font-headline font-black italic text-xl ${i === 0 ? "text-primary-fixed" : "text-on-surface-variant/50"}`}>
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <div className={`w-11 h-11 rounded-full flex items-center justify-center font-headline font-black uppercase shrink-0 border-2 ${i === 0 ? "border-primary-fixed text-primary-fixed" : "border-outline-variant/20 text-on-surface-variant"}`}>
                        {m.displayName.slice(0, 2)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`font-headline font-black uppercase italic truncate ${me ? "text-primary-fixed" : ""}`}>
                          {m.displayName}
                          {me && <span className="ml-2 text-[10px] tracking-widest not-italic">(you)</span>}
                        </p>
                        <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant truncate">
                          {m.department ?? "—"} · {(m.distanceMeters / 1000).toFixed(1)} km
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-headline font-black italic text-lg">{m.steps.toLocaleString()}</p>
                        <p className="text-[8px] font-black uppercase tracking-widest text-on-surface-variant">steps</p>
                      </div>
                    </div>
                  );
                })}
              </div>
              {members.length > 10 && (
                <button
                  type="button"
                  onClick={() => setShowAll((v) => !v)}
                  className="w-full py-4 font-headline text-[10px] font-black uppercase tracking-widest text-primary-fixed bg-surface-container-high/30"
                >
                  {showAll ? "Show top 10" : `View all ${members.length} colleagues`}
                </button>
              )}
            </>
          )}
        </div>
      </section>

      <YourMembership company={company} />

      <section className="pt-8 pb-4 flex flex-col items-center">
        <p className="font-headline text-xl font-black tracking-[0.4em] text-on-surface-variant/40 uppercase italic text-center">
          {company.name}
        </p>
        <p className="text-on-surface-variant font-label text-[8px] uppercase tracking-[0.3em] font-black opacity-40 mt-2">
          Powered by Fit &amp; Lit
        </p>
      </section>
    </>
  );
}

function CompanyCode({ company, isAdmin }: { company: Company; isAdmin: boolean }) {
  const { currentUser } = useAuth();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!company.joinCode) return null;
  const formatted = formatJoinCode(company.joinCode);

  return (
    <div className="relative shrink-0 space-y-2">
      <p className={`${kicker} text-on-surface-variant`}>Invite colleagues</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(formatted);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            } catch {
              toast.error("Couldn't copy. Share the code by hand.");
            }
          }}
          aria-label={`Copy company code ${formatted}`}
          className="inline-flex items-center gap-3 px-5 h-12 rounded-xl bg-kinetic-gradient text-on-primary-fixed shadow-[0_0_30px_rgba(202,253,0,0.25)]"
        >
          <span className="font-headline font-black tracking-[0.3em] text-lg">{formatted}</span>
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        </button>
        {isAdmin && (
          <button
            type="button"
            disabled={busy}
            aria-label="Make a new code"
            title="Make a new code (the old one stops working)"
            onClick={async () => {
              if (!currentUser) return;
              if (!window.confirm("Make a new code? The current code will stop working.")) return;
              setBusy(true);
              try {
                const r = await regenerateCompanyCode(await currentUser.getIdToken(), company.id);
                toast.success(`New code: ${r.formatted}`);
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Couldn't make a new code.");
              } finally {
                setBusy(false);
              }
            }}
            className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center text-on-surface-variant disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
          </button>
        )}
      </div>
    </div>
  );
}

function CorporateRanking({ ranking, myCompanyId }: { ranking: CorporateRankingRow[]; myCompanyId?: string }) {
  const top = ranking[0]?.avgSteps || 1;
  return (
    <section className="bg-surface-container rounded-3xl p-6 md:p-8 relative overflow-hidden shadow-2xl border border-outline-variant/5">
      <div className="flex justify-between items-start mb-8">
        <div>
          <h3 className="font-headline text-2xl font-black uppercase tracking-tight italic">Inter-corporate battle</h3>
          <p className={`${kicker} text-on-surface-variant mt-1`}>{monthLabel(monthId())} · avg steps per employee</p>
        </div>
        <Swords className="text-primary-container w-8 h-8" />
      </div>
      <div className="space-y-6">
        {ranking.slice(0, 10).map((c, i) => {
          const mine = c.companyId === myCompanyId;
          return (
            <div key={c.companyId} className="space-y-2">
              <div className="flex justify-between items-end gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center font-headline font-black uppercase shrink-0 border ${i === 0 ? "text-primary-container border-primary-container/30" : "text-on-surface-variant border-outline-variant/20"}`}>
                    {c.name.slice(0, 2)}
                  </div>
                  <div className="min-w-0">
                    <p className={`font-headline font-black uppercase italic truncate ${mine ? "text-primary-fixed" : ""}`}>
                      {c.name}
                      {mine && <span className="ml-2 text-[10px] tracking-widest not-italic">(you)</span>}
                    </p>
                    <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                      {i === 0 ? "Current leader" : `#${i + 1}`} · {c.memberCount} <Users className="inline w-3 h-3 -mt-0.5" />
                    </p>
                  </div>
                </div>
                <p className="font-headline text-xl font-black italic shrink-0">{c.avgSteps.toLocaleString()}</p>
              </div>
              <div className="h-2.5 w-full bg-surface-container-highest rounded-full overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(c.avgSteps / top) * 100}%` }}
                  className={`h-full ${i === 0 ? "bg-kinetic-gradient" : mine ? "bg-primary-container/60" : "bg-surface-variant"}`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function YourMembership({ company }: { company: Company }) {
  const { currentUser, userProfile, updateUserProfile } = useAuth();
  const queryClient = useQueryClient();
  const [department, setDepartment] = useState(userProfile?.department ?? "");
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const saveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = department.trim().slice(0, 40);
    setSaving(true);
    try {
      await updateUserProfile({ department: value || null });
      toast.success("Department saved. It shows on the leaderboard after the next update.");
    } catch {
      toast.error("Couldn't save your department.");
    } finally {
      setSaving(false);
    }
  };

  const leave = async () => {
    if (!currentUser) return;
    if (!window.confirm(`Leave ${company.name}? You'll drop off its leaderboard.`)) return;
    setLeaving(true);
    try {
      await leaveCompany(await currentUser.getIdToken());
      await updateUserProfile({}).catch(() => {});
      await queryClient.invalidateQueries({ queryKey: ["companyLeaderboard"] });
      toast.success(`You left ${company.name}.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't leave the company.");
      setLeaving(false);
    }
  };

  return (
    <section className="bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10 space-y-4">
      <h3 className="font-headline font-black text-lg uppercase italic">Your membership</h3>
      <form onSubmit={saveDepartment} className="flex flex-col sm:flex-row gap-3">
        <input
          value={department}
          maxLength={40}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="Your department, e.g. Finance"
          aria-label="Your department"
          className={fieldClass}
        />
        <button
          type="submit"
          disabled={saving}
          className="h-12 px-6 rounded-xl bg-surface-container-highest text-primary font-headline font-black uppercase tracking-widest text-xs disabled:opacity-50 shrink-0"
        >
          {saving ? "Saving…" : "Save department"}
        </button>
      </form>
      <button
        type="button"
        onClick={leave}
        disabled={leaving}
        className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-error disabled:opacity-50"
      >
        <LogOut className="w-4 h-4" />
        {leaving ? "Leaving…" : "Leave company"}
      </button>
    </section>
  );
}
