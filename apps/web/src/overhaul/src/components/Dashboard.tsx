import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Flame, Footprints, Play, RefreshCw, Route } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useTeam } from "@/hooks/useTeam";
import {
  challengeStatus,
  daysUntil,
  formatMetric,
  subscribeTeamChallenges,
  type Challenge,
} from "@/lib/competitionService";
import { getRanks } from "@/lib/ranks";
import Photo from "./Photo";
import TopBar from "./TopBar";

interface DashboardProps {
  userName?: string | null;
  todaySteps: number;
  stepsGoal: number;
  todayCalories: number;
  caloriesGoal: number;
  todayDistanceMeters: number;
  distanceGoalMeters: number;
  weeklyBarPercentages: number[];
  weeklyStepCounts: number[];
  /** One label per bar, oldest first; the last bar is today. */
  weeklyDayLabels: string[];
  googleFitConnected: boolean;
  onConnectGoogleFit: () => void;
  onSyncGoogleFit: () => void | Promise<void>;
  isSyncingGoogleFit: boolean;
}

function greeting(hour = new Date().getHours()) {
  return hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
}

export default function Dashboard(props: DashboardProps) {
  const { weeklyStepCounts, weeklyBarPercentages, weeklyDayLabels } = props;
  const [day, setDay] = useState<number | null>(null);
  const firstName = props.userName?.trim().split(/\s+/)[0];
  const weekTotal = weeklyStepCounts.reduce((n, v) => n + v, 0);

  return (
    <div className="relative min-h-screen bg-background pb-32 text-on-surface">
      <div className="absolute inset-x-0 top-0 h-[470px]">
        <Photo name="legs" at="34% 50%" className="shade" />
      </div>
      <TopBar overPhoto />

      <section className="relative z-10 mx-auto flex h-[366px] max-w-xl flex-col justify-between px-5 pt-3 text-white">
        <h1 className="break-words font-headline text-[62px] leading-[0.86]">
          {greeting()}
          {firstName ? (
            <>
              ,<br />
              {firstName}
            </>
          ) : null}
        </h1>
        <div>
          <p className="text-sm" aria-live="polite">
            <b className="text-base">{(day === null ? weekTotal : (weeklyStepCounts[day] ?? 0)).toLocaleString()}</b>{" "}
            {day === null ? "steps in the last 7 days" : `steps ${day === 6 ? "today" : `on ${weeklyDayLabels[day]}`}`}
          </p>
          <div className="mt-2 grid h-28 grid-cols-7 gap-2">
            {weeklyBarPercentages.map((percent, i) => {
              const lit = i === (day ?? 6);
              return (
                <button
                  key={i}
                  type="button"
                  aria-pressed={day === i}
                  aria-label={`${weeklyDayLabels[i]}: ${(weeklyStepCounts[i] ?? 0).toLocaleString()} steps`}
                  onClick={() => setDay(day === i ? null : i)}
                  className="flex h-full min-w-0 flex-col items-center gap-1"
                >
                  <span className="flex min-h-0 w-full flex-1 items-end">
                    <span
                      className={`block w-full rounded-[9px] ${lit ? "bg-primary-container" : "bg-white/35"}`}
                      style={{ height: `${Math.max(percent, 5)}%` }}
                    />
                  </span>
                  <span className="text-[12px]">{weeklyDayLabels[i]}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto mt-11 max-w-xl space-y-3.5 px-5">
        <Link
          to="/run"
          className="flex items-center gap-4 rounded-[26px] bg-primary-container p-4 text-on-primary-container"
        >
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#182000] text-[#cafd00]">
            <Play className="h-6 w-6 fill-current" aria-hidden />
          </span>
          <span>
            <span className="block font-headline text-[34px]">Start a run</span>
            <span className="block text-sm font-bold">Time, steps, distance and your trail</span>
          </span>
        </Link>

        <Rings {...props} />
        <LiveBattle />
        <RankStrip />

        <Link to="/map" className="relative block h-28 overflow-hidden rounded-[26px] text-white">
          <Photo name="road" at="40% 60%" move="back" className="shade" />
          <span className="absolute bottom-3.5 left-5 z-10 text-lg font-extrabold">Find a safe trail</span>
          <ChevronRight className="absolute bottom-4 right-4 z-10 h-6 w-6" aria-hidden />
        </Link>

        <section className="tile flex items-center justify-between gap-4">
          <div>
            <h2 className="font-bold">Google Health</h2>
            <p className="text-[13px] text-on-surface-variant">
              {props.googleFitConnected ? "Steps your phone or watch measured" : "Connect it so your steps count"}
            </p>
          </div>
          {props.googleFitConnected ? (
            <button
              type="button"
              onClick={() => void props.onSyncGoogleFit()}
              disabled={props.isSyncingGoogleFit}
              className="btn btn-soft shrink-0 px-5 py-2.5 text-xl"
            >
              <RefreshCw className={`h-4 w-4 ${props.isSyncingGoogleFit ? "animate-spin" : ""}`} aria-hidden />
              {props.isSyncingGoogleFit ? "Syncing…" : "Sync"}
            </button>
          ) : (
            <button type="button" onClick={props.onConnectGoogleFit} className="btn shrink-0 px-5 py-2.5 text-xl">
              Connect
            </button>
          )}
        </section>
      </main>
    </div>
  );
}

function Rings(p: DashboardProps) {
  const km = (m: number) => (m / 1000).toFixed(1);
  return (
    <section aria-label="Today" className="grid grid-cols-3 gap-2 rounded-[26px] bg-surface-container-low px-2 py-5">
      <Ring
        metric="steps"
        color="text-steps"
        icon={<Footprints className="h-6 w-6" />}
        ratio={p.todaySteps / p.stepsGoal}
        value={p.todaySteps.toLocaleString()}
        goal={`of ${p.stepsGoal.toLocaleString()}`}
      />
      <Ring
        metric="calories"
        color="text-error"
        icon={<Flame className="h-6 w-6" />}
        ratio={p.todayCalories / p.caloriesGoal}
        value={p.todayCalories.toLocaleString()}
        goal={`of ${p.caloriesGoal.toLocaleString()} kcal`}
      />
      <Ring
        metric="distance"
        color="text-secondary"
        icon={<Route className="h-6 w-6" />}
        ratio={p.todayDistanceMeters / p.distanceGoalMeters}
        value={km(p.todayDistanceMeters)}
        goal={`of ${km(p.distanceGoalMeters)} km`}
      />
    </section>
  );
}

const AROUND = 2 * Math.PI * 34;

function Ring({
  metric,
  color,
  icon,
  ratio,
  value,
  goal,
}: {
  metric: string;
  color: string;
  icon: ReactNode;
  ratio: number;
  value: string;
  goal: string;
}) {
  return (
    <Link
      to={`/steps?metric=${metric}`}
      aria-label={`${metric}: ${value} ${goal} today. See history`}
      className="grid min-w-0 justify-items-center text-center"
    >
      <span className="relative grid h-20 w-20 place-items-center">
        <svg viewBox="0 0 80 80" className={`absolute inset-0 -rotate-90 ${color}`} aria-hidden>
          <circle cx="40" cy="40" r="34" fill="none" strokeWidth="8" className="stroke-surface-container-highest" />
          {ratio > 0 ? (
            <circle
              cx="40"
              cy="40"
              r="34"
              fill="none"
              stroke="currentColor"
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${AROUND * Math.min(1, ratio)} ${AROUND}`}
            />
          ) : null}
        </svg>
        {icon}
      </span>
      <span className="mt-2 font-headline text-[28px]">{value}</span>
      <span className="text-[13px] text-on-surface-variant">{goal}</span>
    </Link>
  );
}

/** The team's live battle, if there is one with a rival in it. */
function LiveBattle() {
  const { team } = useTeam();
  const [battle, setBattle] = useState<Challenge | null>(null);
  useEffect(() => {
    if (!team?.id) return setBattle(null);
    return subscribeTeamChallenges(
      team.id,
      (list) => setBattle(list.find((c) => challengeStatus(c) === "live" && c.standings.length > 1) ?? null),
      () => setBattle(null)
    );
  }, [team?.id]);

  const mine = battle?.standings.find((s) => s.teamId === team?.id);
  const rival = battle?.standings.find((s) => s.teamId !== team?.id);
  if (!battle || !mine || !rival) return null;
  const lead = mine.total - rival.total;
  const left = daysUntil(battle.endDate) + 1;
  const share = mine.total + rival.total > 0 ? (mine.total / (mine.total + rival.total)) * 100 : 50;
  return (
    <Link to="/challenges" className="tile block">
      <span className="rounded-full bg-primary-container px-3 py-1 text-[13px] font-bold text-on-primary-container">
        Live battle
      </span>
      <span className="mt-3 block font-headline text-4xl">
        {lead === 0 ? "Neck and neck" : `${formatMetric(Math.abs(lead), battle.metric)} ${lead > 0 ? "ahead" : "behind"}`}
      </span>
      <span className="mt-1 block text-[13px] text-on-surface-variant">
        {mine.teamName} against {rival.teamName}, {left === 1 ? "last day" : `${left} days left`}
      </span>
      <span className="mt-3 block h-3 overflow-hidden rounded-full bg-error">
        <span className="block h-full bg-steps" style={{ width: `${share}%` }} />
      </span>
    </Link>
  );
}

function RankStrip() {
  const { currentUser } = useAuth();
  const { data } = useQuery({
    queryKey: ["ranks", currentUser?.uid, "steps"],
    queryFn: async () => getRanks(await currentUser!.getIdToken(), "steps"),
    enabled: Boolean(currentUser),
    staleTime: 5 * 60_000,
  });
  const places = [
    { view: "everyone", label: "Everyone", rank: data?.everyone.rank },
    { view: "team", label: "My team", rank: data?.team?.rank },
    { view: "work", label: "At work", rank: data?.company?.rank },
  ];
  return (
    <section className="tile">
      <h2 className="font-bold">Your rank this month</h2>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {places.map(({ view, label, rank }) => (
          <Link key={view} to={`/leaderboard?view=${view}`} className="rounded-2xl bg-surface-container-highest px-3 py-2.5">
            <span className="block font-headline text-[34px]">{rank ? `#${rank}` : "–"}</span>
            <span className="block text-[13px] text-on-surface-variant">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
