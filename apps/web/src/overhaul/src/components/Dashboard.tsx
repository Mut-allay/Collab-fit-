import { useState } from "react";
import { motion } from "framer-motion";
import {
  Zap,
  Trophy,
  Briefcase,
  Swords,
  MapPin,
  Loader2,
  Link2,
  RefreshCw,
  Footprints,
  Flame,
  Route,
  ChevronRight,
} from "lucide-react";
import type { ScreenState } from "@/overhaul/src/types";
import { ActivityRingGroup } from "@/overhaul/src/components/ui/ActivityRing";

interface DashboardProps {
  onNavigate: (screen: ScreenState) => void;
  userAvatarUrl?: string | null;
  userName?: string | null;
  todaySteps?: number;
  stepsGoal?: number;
  todayCalories?: number;
  caloriesGoal?: number;
  todayDistanceMeters?: number;
  distanceGoalMeters?: number;
  weeklyBarPercentages?: number[];
  weeklyStepCounts?: number[];
  weeklyDistanceMeters?: number[];
  /** One label per bar, oldest first; the last bar is today. */
  weeklyDayLabels?: string[];
  googleFitConnected?: boolean;
  onConnectGoogleFit?: () => void;
  onSyncGoogleFit?: () => void | Promise<void>;
  isSyncingGoogleFit?: boolean;
  teamLeaderboardName?: string | null;
  teamLeaderboardRank?: string | null;
  teamLeaderboardPoints?: string | null;
}

const DEFAULT_WEEKLY = [0, 0, 0, 0, 0, 0, 0];

export default function Dashboard({
  onNavigate,
  userAvatarUrl,
  userName,
  todaySteps = 0,
  stepsGoal = 10_000,
  todayCalories = 0,
  caloriesGoal = 600,
  todayDistanceMeters = 0,
  distanceGoalMeters = 8000,
  weeklyBarPercentages,
  weeklyStepCounts,
  weeklyDistanceMeters,
  weeklyDayLabels,
  googleFitConnected = false,
  onConnectGoogleFit,
  onSyncGoogleFit,
  isSyncingGoogleFit = false,
  teamLeaderboardName,
  teamLeaderboardRank,
  teamLeaderboardPoints,
}: DashboardProps) {
  const weeklyData = weeklyBarPercentages ?? DEFAULT_WEEKLY;
  const [selectedDay, setSelectedDay] = useState(6);
  const stepsRatio = Math.min(1, todaySteps / Math.max(1, stepsGoal));
  const calRatio = Math.min(1, todayCalories / Math.max(1, caloriesGoal));
  const distRatio = Math.min(
    1,
    todayDistanceMeters / Math.max(1, distanceGoalMeters)
  );
  const distKm = todayDistanceMeters / 1000;
  const distGoalKm = distanceGoalMeters / 1000;
  const initials = (userName ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-background text-on-surface font-body pb-32 selection:bg-primary-container selection:text-on-primary-container">
      {/* Top Bar */}
      <header className="fixed top-0 w-full z-50 bg-background/60 backdrop-blur-2xl flex justify-between items-center px-6 h-20 border-b border-outline-variant/10">
        <div className="flex items-center gap-2">
          <Zap className="text-primary-fixed w-6 h-6 fill-current" />
          <h1 className="font-headline font-black tracking-tighter uppercase text-2xl italic text-primary-fixed tracking-widest">
            FIT &amp; LIT
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("profile")}
          aria-label="Your profile"
          className="w-10 h-10 rounded-full overflow-hidden border-2 border-primary-container bg-surface-container-highest flex items-center justify-center"
        >
          {userAvatarUrl ? (
            <img className="w-full h-full object-cover" src={userAvatarUrl} alt="" />
          ) : (
            <span className="font-headline font-black text-sm text-primary">{initials || "ME"}</span>
          )}
        </button>
      </header>

      <main className="pt-28 px-6 max-w-5xl mx-auto space-y-12">
        {/* Daily Activity Rings — compact, single-screen, Apple Fitness style */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-surface-container-low rounded-3xl p-6 shadow-lg border border-outline-variant/10 flex items-center gap-5 sm:gap-6 relative"
        >
          <button
            type="button"
            onClick={() => onNavigate("steps")}
            aria-label="See your steps history"
            className="absolute inset-0 z-10 rounded-3xl"
          />
          <ChevronRight className="absolute top-5 right-4 w-5 h-5 text-on-surface-variant" aria-hidden />
          <div className="relative flex items-center justify-center shrink-0 w-32 h-32 sm:w-44 sm:h-44">
            <ActivityRingGroup
              size={176}
              strokeWidth={13}
              gap={5}
              rings={[
                { ratio: stepsRatio, colorClassName: "text-primary-container" },
                { ratio: calRatio, colorClassName: "text-error" },
                { ratio: distRatio, colorClassName: "text-secondary" },
              ]}
            />
            <div className="absolute text-center">
              <span className="block font-headline text-lg sm:text-3xl leading-none font-black">
                {Math.round(((stepsRatio + calRatio + distRatio) / 3) * 100)}%
              </span>
              <span className="block font-label text-[8px] sm:text-[10px] text-on-surface-variant mt-0.5 uppercase tracking-widest">
                Today
              </span>
            </div>
          </div>

          <div className="flex-1 space-y-3 min-w-0">
            <div className="flex items-center gap-3">
              <Footprints className="w-4 h-4 text-primary-container shrink-0" />
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-headline font-bold text-lg leading-none">
                  {todaySteps.toLocaleString()}
                </span>
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-wide sm:tracking-widest whitespace-nowrap">
                  / {stepsGoal.toLocaleString()} steps
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Flame className="w-4 h-4 text-error shrink-0" />
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-headline font-bold text-lg leading-none">
                  {todayCalories.toLocaleString()}
                </span>
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-wide sm:tracking-widest whitespace-nowrap">
                  / {caloriesGoal.toLocaleString()} kcal
                </span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Route className="w-4 h-4 text-secondary shrink-0" />
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-headline font-bold text-lg leading-none">
                  {distKm.toFixed(1)}
                </span>
                <span className="font-label text-[10px] text-on-surface-variant uppercase tracking-wide sm:tracking-widest whitespace-nowrap">
                  / {distGoalKm.toFixed(1)} km
                </span>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Main Grid Section */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Compete */}
          <div className="md:col-span-2 relative h-full min-h-[360px] rounded-3xl overflow-hidden shadow-2xl border border-outline-variant/10 bg-surface-container-low">
            <div className="absolute -top-24 -right-24 w-80 h-80 bg-primary-container/15 rounded-full blur-[100px]" />
            <div
              className="absolute inset-0 opacity-20 pointer-events-none"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 2px 2px, rgba(202, 253, 0, 0.15) 1px, transparent 0)",
                backgroundSize: "24px 24px",
              }}
            />
            <div className="absolute -bottom-8 -right-4 font-headline text-[110px] font-black italic text-on-surface-variant/5 select-none pointer-events-none">
              STEPS
            </div>
            <div className="relative p-8 h-full flex flex-col justify-end space-y-4">
              <span className="inline-block self-start bg-error text-on-error font-label text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest">
                Every step counts
              </span>
              <h2 className="font-headline text-5xl font-black italic uppercase leading-[0.9]">
                Out-walk <br />
                <span className="text-primary-fixed">your rivals.</span>
              </h2>
              <p className="text-on-surface-variant text-sm max-w-md">
                Your steps sync from your phone or watch. Take your team into a battle, or find a
                safe trail for today's run.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => onNavigate("challenges")}
                  className="inline-flex items-center gap-2 bg-kinetic-gradient text-on-primary-fixed px-8 py-4 rounded-xl font-headline font-bold uppercase tracking-widest active:scale-95 transition-all shadow-xl shadow-primary/20"
                >
                  <Swords className="w-5 h-5" />
                  Team battles
                </button>
                <button
                  onClick={() => onNavigate("map")}
                  className="inline-flex items-center gap-2 bg-surface-container-highest text-on-surface px-8 py-4 rounded-xl font-headline font-bold uppercase tracking-widest active:scale-95 transition-all border border-outline-variant/20"
                >
                  <MapPin className="w-5 h-5 text-primary" />
                  Trails map
                </button>
              </div>
            </div>
          </div>

          {/* Right Column Stack */}
          <div className="flex flex-col gap-6">
            {/* Google Health */}
            <div className="bg-surface-container-low rounded-3xl p-6 shadow-lg border border-outline-variant/10 space-y-4">
              <div className="flex justify-between items-start">
                <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-bold">
                  Data pipeline
                </span>
                <Link2 className="text-primary-container w-5 h-5" />
              </div>
              <h3 className="font-headline text-xl font-bold">Google Health</h3>
              <p className="text-on-surface-variant font-body text-sm leading-relaxed">
                {googleFitConnected
                  ? "Connected — syncs the last 7 days of steps your phone or watch measured. Manual entries don't count."
                  : "Connect Google Health so the steps your phone or watch measures count toward the leaderboard."}
              </p>
              <div className="flex flex-col gap-2">
                {!googleFitConnected ? (
                  <button
                    type="button"
                    onClick={() => onConnectGoogleFit?.()}
                    className="w-full bg-kinetic-gradient text-on-primary-fixed font-label font-bold py-3 rounded-xl uppercase text-[10px] tracking-widest shadow-lg shadow-primary/20 hover:opacity-95 active:scale-[0.98] transition-all"
                  >
                    Connect Google Health
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSyncingGoogleFit}
                    onClick={() => void onSyncGoogleFit?.()}
                    className="w-full inline-flex items-center justify-center gap-2 bg-surface-container-highest text-primary font-label font-bold py-3 rounded-xl uppercase text-[10px] tracking-widest hover:bg-surface-bright transition-colors disabled:opacity-60"
                  >
                    {isSyncingGoogleFit ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        Syncing…
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4 shrink-0" />
                        Sync now
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Team leaderboard card */}
            <div className="bg-surface-container rounded-3xl p-6 shadow-lg border border-outline-variant/10">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant font-bold">
                    Your Team
                  </span>
                  <h3 className="font-headline text-2xl font-black mt-2">Leaderboard</h3>
                </div>
                <div className="text-right">
                  <p className="font-headline text-4xl font-black text-primary-fixed">
                    {teamLeaderboardRank ? teamLeaderboardRank.replace(/^0+/, "") : "—"}
                  </p>
                  <span className="block text-[10px] uppercase tracking-widest text-on-surface-variant">
                    Team rank
                  </span>
                </div>
              </div>
              <div className="mt-6 border-t border-outline-variant/10 pt-5">
                <p className="text-on-surface-variant text-sm">
                  {teamLeaderboardName ?? "No team joined yet"}
                </p>
                <p className="font-headline text-3xl font-black mt-3">
                  {teamLeaderboardPoints ?? "—"}
                  <span className="text-sm font-semibold text-on-surface-variant ml-2">pts</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(teamLeaderboardName ? "leaderboard" : "teams")}
                className="w-full mt-5 bg-surface-container-highest text-primary font-label font-bold py-3 rounded-xl uppercase text-[10px] tracking-widest hover:bg-surface-bright transition-colors"
              >
                {teamLeaderboardName ? "View leaderboard" : "Join or create a team"}
              </button>
            </div>

            {/* Corporate Hub Access */}
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              onClick={() => onNavigate("corporate")}
              className="text-left bg-surface-container rounded-3xl p-6 shadow-xl border-l-4 border-secondary cursor-pointer group"
            >
              <div className="flex justify-between items-start mb-4">
                <div className="bg-primary-container/20 p-3 rounded-2xl">
                  <Briefcase className="text-primary-container w-6 h-6" />
                </div>
                <Trophy className="text-secondary w-5 h-5" />
              </div>
              <h3 className="font-headline font-black text-xl uppercase italic">Corporate Arena</h3>
              <p className="text-sm text-on-surface-variant mt-1">
                Compete with your colleagues and departments on your company's leaderboard.
              </p>
            </motion.button>
          </div>
        </div>

        {/* Weekly Progress Section */}
        <section className="space-y-6">
          <div className="flex justify-between items-end gap-3">
            <h3 className="font-headline text-3xl font-black italic uppercase tracking-tight">Weekly Steps</h3>
            <button
              type="button"
              onClick={() => onNavigate("steps")}
              className="inline-flex items-center gap-1 py-2 font-label text-xs font-bold text-primary whitespace-nowrap"
            >
              See history
              <ChevronRight className="w-4 h-4" aria-hidden />
            </button>
          </div>
          <div className="bg-surface-container rounded-3xl p-6 shadow-lg border border-outline-variant/10">
            <p className="text-sm text-on-surface-variant" aria-live="polite">
              <span className="font-headline text-xl font-bold text-on-surface">
                {(weeklyStepCounts?.[selectedDay] ?? 0).toLocaleString()}
              </span>{" "}
              steps, {((weeklyDistanceMeters?.[selectedDay] ?? 0) / 1000).toFixed(1)} km{" "}
              {selectedDay === 6 ? "today" : `on ${weeklyDayLabels?.[selectedDay] ?? ""}`}
            </p>
            <div className="mt-5 grid grid-cols-7 gap-3 h-36">
              {weeklyData.map((val, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setSelectedDay(idx)}
                  aria-pressed={idx === selectedDay}
                  aria-label={`${weeklyDayLabels?.[idx] ?? ""}: ${(weeklyStepCounts?.[idx] ?? 0).toLocaleString()} steps`}
                  className="flex flex-col items-center gap-2 h-full min-w-0"
                >
                  <span className="flex-1 w-full flex items-end min-h-0">
                    <motion.span
                      initial={{ height: 0 }}
                      animate={{ height: `${val}%` }}
                      transition={{ delay: idx * 0.05, duration: 0.5 }}
                      className={`block w-full rounded-full ${idx === selectedDay ? "bg-kinetic-gradient" : "bg-primary-container/30"}`}
                    />
                  </span>
                  <span className={`font-label text-[11px] ${idx === selectedDay ? "text-primary font-black" : "text-on-surface-variant"}`}>
                    {weeklyDayLabels?.[idx]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
