/**
 * The run in progress. It lives outside the pages, so moving around the app
 * doesn't stop it, and is kept in local storage, so a reload doesn't lose it.
 */
import { create } from "zustand";
import { addFix, estimateSteps, thinTrail, type RunPoint } from "@/lib/runMath";
import { countSteps } from "@/lib/stepSource";
import type { SavedRun } from "@/lib/runService";

export type ActiveRun = {
  id: string;
  uid: string;
  startedAt: number;
  /** Moving time before the current stretch. */
  movedMs: number;
  /** When the current stretch began, or null while paused. */
  since: number | null;
  points: RunPoint[];
  metres: number;
  countedSteps: number;
};

type RunStore = {
  run: ActiveRun | null;
  /** Why there's no trail, in words for the runner. */
  gpsProblem: string | null;
  start: (uid: string) => void;
  pause: () => void;
  resume: () => void;
  clear: () => void;
};

const KEY = "fitlit-run";

function load(): ActiveRun | null {
  try {
    const run = JSON.parse(localStorage.getItem(KEY) ?? "null") as ActiveRun | null;
    return run?.id && Array.isArray(run.points) ? run : null;
  } catch {
    return null;
  }
}

function store(run: ActiveRun | null) {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage full or blocked: the run still works until the page closes.
  }
}

export const elapsedMs = (run: ActiveRun, now = Date.now()) =>
  run.movedMs + (run.since === null ? 0 : Math.max(0, now - run.since));

/** Phones without a working counter get an estimate once they've clearly moved. */
export const stepsAreEstimated = (run: ActiveRun) => run.countedSteps === 0 && run.metres >= 50;
export const stepsOf = (run: ActiveRun) =>
  stepsAreEstimated(run) ? estimateSteps(run.metres) : run.countedSteps;

export function toSavedRun(run: ActiveRun): SavedRun {
  return {
    id: run.id,
    startedAt: new Date(run.startedAt),
    durationMs: Math.round(elapsedMs(run)),
    distanceMeters: Math.round(run.metres),
    steps: stepsOf(run),
    stepsEstimated: stepsAreEstimated(run),
    points: thinTrail(run.points),
  };
}

let stopSensors: (() => void) | null = null;

export const useRunStore = create<RunStore>((set, get) => {
  const update = (change: Partial<ActiveRun>) => {
    const { run } = get();
    if (!run) return;
    const next = { ...run, ...change };
    set({ run: next });
    store(next);
  };

  const startSensors = () => {
    stopSensors?.();
    let afterPause = (get().run?.points.length ?? 0) > 0;
    let watch: number | null = null;
    if ("geolocation" in navigator) {
      watch = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) => {
          const { run } = get();
          if (!run) return;
          if (get().gpsProblem) set({ gpsProblem: null });
          const fix = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy, t: timestamp };
          const added = addFix(run.points, fix, afterPause);
          if (!added) return;
          afterPause = false;
          update({ points: [...run.points, added.point], metres: run.metres + added.metres });
        },
        (err) =>
          set({
            gpsProblem:
              err.code === err.PERMISSION_DENIED
                ? "Location is off, so there's no trail or distance. Allow location for this site in your phone's settings."
                : "Looking for GPS. It works best outside.",
          }),
        { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 }
      );
    } else {
      set({ gpsProblem: "This browser can't share your location, so there's no trail or distance." });
    }

    const stopSteps = countSteps((added) => {
      const { run } = get();
      if (run) update({ countedSteps: run.countedSteps + added });
    });

    // The phone stops the sensors when its screen locks, so keep it awake.
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const stayAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      const next = await navigator.wakeLock.request("screen").catch(() => null);
      if (stopped) void next?.release();
      else lock = next;
    };
    void stayAwake();
    document.addEventListener("visibilitychange", stayAwake);

    stopSensors = () => {
      stopped = true;
      if (watch !== null) navigator.geolocation.clearWatch(watch);
      stopSteps();
      document.removeEventListener("visibilitychange", stayAwake);
      void lock?.release();
      stopSensors = null;
    };
  };

  const saved = load();
  // After a reload mid-run, carry on once the store exists.
  if (saved && saved.since !== null) queueMicrotask(startSensors);

  return {
    run: saved,
    gpsProblem: null,
    start: (uid) => {
      const now = Date.now();
      const run: ActiveRun = {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        uid,
        startedAt: now,
        movedMs: 0,
        since: now,
        points: [],
        metres: 0,
        countedSteps: 0,
      };
      set({ run, gpsProblem: null });
      store(run);
      startSensors();
    },
    pause: () => {
      const { run } = get();
      if (!run || run.since === null) return;
      stopSensors?.();
      update({ movedMs: elapsedMs(run), since: null });
    },
    resume: () => {
      const { run } = get();
      if (!run || run.since !== null) return;
      update({ since: Date.now() });
      startSensors();
    },
    clear: () => {
      stopSensors?.();
      set({ run: null, gpsProblem: null });
      store(null);
    },
  };
});

/** The signed-in person's run; someone else's (shared phone) is left alone. */
export const useActiveRun = (uid: string | undefined) =>
  useRunStore((s) => (s.run && s.run.uid === uid ? s.run : null));
