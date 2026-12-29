import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Footprints, Pause, Play, Square } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { formatClock, formatPace } from "@/lib/runMath";
import { saveRun } from "@/lib/runService";
import { askForMotion } from "@/lib/stepSource";
import { elapsedMs, stepsAreEstimated, stepsOf, toSavedRun, useActiveRun, useRunStore } from "@/store/runStore";
import Photo from "@/overhaul/src/components/Photo";
import TrailMap, { MapCredit } from "@/overhaul/src/components/TrailMap";
import { roundButton } from "@/overhaul/src/components/TopBar";
import ThemeToggle from "@/overhaul/src/components/ThemeToggle";

const SAVE_TIMEOUT_MS = 12_000;

export default function RunPage() {
  const { currentUser } = useAuth();
  const run = useActiveRun(currentUser?.uid);
  return run ? <LiveRun /> : <ReadyToRun />;
}

function ReadyToRun() {
  const { currentUser } = useAuth();
  const start = useRunStore((s) => s.start);
  return (
    <main className="relative flex min-h-[100dvh] flex-col overflow-hidden text-white">
      <Photo name="legs" at="34% 50%" move="in" className="shade" />
      <header className="relative z-10 mx-auto flex h-20 w-full max-w-xl items-center justify-between px-5">
        <Link to="/dashboard" aria-label="Back to Home" className={roundButton}>
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <ThemeToggle />
      </header>
      <div className="relative z-10 mx-auto mt-auto w-full max-w-xl px-5 pb-10">
        <h1 className="font-headline text-[68px] leading-[0.88]">
          Ready when
          <br />
          you are
        </h1>
        <p className="mt-4 max-w-[36ch]">
          Walk or run. We'll time it, count your steps and draw your trail. Keep this screen open while you move.
        </p>
        <button
          type="button"
          onClick={() => {
            // Must come first: iPhones only allow the motion prompt during the tap.
            void askForMotion().then(() => currentUser && start(currentUser.uid));
          }}
          className="btn btn-lime mt-6 w-full py-5 text-3xl"
        >
          <Play className="h-6 w-6 fill-current" aria-hidden />
          Start
        </button>
        <Link to="/steps#runs" className="btn btn-glass mt-2.5 w-full">
          Past runs
        </Link>
        <p className="mt-3 text-center text-[13px] text-white/80">
          Your phone will ask to use your location
          {typeof DeviceMotionEvent !== "undefined" && "requestPermission" in DeviceMotionEvent ? " and motion" : ""}
        </p>
      </div>
    </main>
  );
}

function LiveRun() {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const run = useRunStore((s) => s.run)!;
  const { gpsProblem, pause, resume, clear } = useRunStore();
  const [now, setNow] = useState(Date.now());
  const [saving, setSaving] = useState(false);
  const paused = run.since === null;

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [paused]);

  const elapsed = elapsedMs(run, Math.max(now, run.since ?? 0));

  const finish = async () => {
    if (!currentUser) return;
    pause();
    const current = useRunStore.getState().run!;
    if (current.metres < 20 && stepsOf(current) < 20) {
      if (window.confirm("There's hardly any movement in this one. Throw it away?")) {
        clear();
        navigate("/dashboard", { replace: true });
      }
      return;
    }
    setSaving(true);
    const saved = toSavedRun(current);
    try {
      await Promise.race([
        saveRun(currentUser.uid, saved),
        new Promise((_, fail) => setTimeout(() => fail(new Error("timeout")), SAVE_TIMEOUT_MS)),
      ]);
      queryClient.setQueryData(["run", currentUser.uid, saved.id], saved);
      void queryClient.invalidateQueries({ queryKey: ["runs"] });
      clear();
      navigate(`/runs/${saved.id}`, { replace: true, state: { justFinished: true } });
    } catch (err) {
      console.error("Could not save the run:", err);
      toast.error("Couldn't save yet. Your run is safe on this phone. Check your internet and tap Finish again.");
      setSaving(false);
    }
  };

  return (
    <main className="relative h-[100dvh] overflow-hidden bg-background text-on-surface">
      <div className="absolute inset-x-0 top-0 bottom-[300px] isolate z-0">
        <TrailMap points={run.points} live />
      </div>

      <header className="pointer-events-none relative z-10 mx-auto flex h-20 max-w-xl items-center justify-between px-5 [&>*]:pointer-events-auto">
        <Link to="/dashboard" aria-label="Leave this page. Your run keeps going" className={roundButton}>
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <ThemeToggle />
      </header>

      {gpsProblem || (run.points.length === 0 && !paused) ? (
        <p className="glass relative z-10 mx-5 rounded-2xl px-4 py-3 text-sm sm:mx-auto sm:max-w-md" role="status">
          {gpsProblem ?? "Finding you on the map. This can take a few seconds outside."}
        </p>
      ) : null}

      <section className="absolute inset-x-0 bottom-0 z-10">
        <div className="mx-auto max-w-xl">
          <MapCredit className="px-4 pb-1 text-right" />
          <div className="rounded-t-[30px] bg-surface-container-low px-5 pb-8 pt-5 shadow-[0_-10px_30px_rgba(0,0,0,0.18)]">
            <p className="text-center text-sm font-bold text-on-surface-variant">{paused ? "Paused" : "Time"}</p>
            <p className="text-center font-headline text-[84px] leading-[0.9] tabular-nums" role="timer">
              {formatClock(elapsed)}
            </p>
            <dl className="mt-3 grid grid-cols-3 text-center">
              <Figure label={stepsAreEstimated(run) ? "Steps (estimate)" : "Steps"} value={stepsOf(run).toLocaleString()} />
              <Figure label="Kilometres" value={(run.metres / 1000).toFixed(2)} />
              <Figure label="Min per km" value={formatPace(elapsed, run.metres)} />
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2.5">
              {paused ? (
                <button type="button" onClick={resume} disabled={saving} className="btn btn-lime">
                  <Play className="h-5 w-5 fill-current" aria-hidden />
                  Carry on
                </button>
              ) : (
                <button type="button" onClick={pause} className="btn btn-soft">
                  <Pause className="h-5 w-5 fill-current" aria-hidden />
                  Pause
                </button>
              )}
              <button type="button" onClick={() => void finish()} disabled={saving} className="btn">
                <Square className="h-4 w-4 fill-current" aria-hidden />
                {saving ? "Saving…" : "Finish"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-[13px] text-on-surface-variant">{label}</dt>
      <dd className="font-headline text-4xl tabular-nums">{value}</dd>
    </div>
  );
}

/** Small reminder on other pages while a run is going. */
export function RunPill() {
  const { currentUser } = useAuth();
  const run = useActiveRun(currentUser?.uid);
  const { pathname } = useLocation();
  const [, tick] = useState(0);
  const moving = Boolean(run && run.since !== null);
  useEffect(() => {
    if (!moving) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [moving]);
  // The map has its own button in the same place.
  if (!run || pathname === "/map") return null;
  return (
    <Link
      to="/run"
      className="fixed inset-x-0 bottom-[116px] z-[600] mx-auto flex w-max items-center gap-2 rounded-full bg-primary-container px-5 py-3 text-sm font-extrabold text-on-primary-container shadow-xl"
    >
      <Footprints className="h-4 w-4" aria-hidden />
      <span className="tabular-nums">{formatClock(elapsedMs(run))}</span>
      {moving ? "Back to your run" : "Paused. Carry on"}
    </Link>
  );
}
