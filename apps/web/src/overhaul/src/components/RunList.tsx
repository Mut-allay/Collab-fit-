import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Play } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { formatClock, segments } from "@/lib/runMath";
import { getRuns, type SavedPoint } from "@/lib/runService";

const FEW = 3;

/** Earlier runs, newest first, each with a small drawing of its trail. */
export default function RunList() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid;
  const [all, setAll] = useState(false);
  const section = useRef<HTMLElement>(null);
  const { hash } = useLocation();
  const { data: runs = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["runs", uid],
    queryFn: () => getRuns(uid!),
    enabled: Boolean(uid),
  });

  // "Past runs" links here, below the charts.
  useEffect(() => {
    if (hash === "#runs") section.current?.scrollIntoView();
  }, [hash, isLoading]);

  return (
    <section ref={section} id="runs" className="tile scroll-mt-24">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline text-3xl">Your runs</h2>
        <Link to="/run" className="btn px-4 py-2 text-xl">
          <Play className="h-4 w-4 fill-current" aria-hidden />
          Start
        </Link>
      </div>
      {isError ? (
        <p className="mt-3 text-sm text-on-surface-variant">
          Couldn't load your runs.{" "}
          <button type="button" onClick={() => void refetch()} className="font-bold text-primary">
            Try again
          </button>
        </p>
      ) : isLoading ? (
        <p className="mt-3 text-sm text-on-surface-variant">Loading…</p>
      ) : runs.length === 0 ? (
        <p className="mt-3 text-sm text-on-surface-variant">
          Nothing yet. Start a run and your trail, time and steps will show here.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-outline/20">
          {(all ? runs : runs.slice(0, FEW)).map((run) => (
            <li key={run.id}>
              <Link to={`/runs/${run.id}`} className="flex items-center gap-4 py-3">
                <TrailSketch points={run.points} />
                <span className="min-w-0 flex-1">
                  <span className="block font-headline text-2xl">{(run.distanceMeters / 1000).toFixed(2)} km</span>
                  <span className="block text-[13px] text-on-surface-variant">
                    {run.startedAt.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}
                    {", "}
                    {formatClock(run.durationMs)}, {run.steps.toLocaleString()} steps
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 text-on-surface-variant" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {runs.length > FEW ? (
        <button type="button" onClick={() => setAll((v) => !v)} className="text-sm font-bold text-primary">
          {all ? "Show fewer" : `Show all ${runs.length}`}
        </button>
      ) : null}
    </section>
  );
}

function TrailSketch({ points }: { points: SavedPoint[] }) {
  const cos = Math.cos(((points[0]?.lat ?? 0) * Math.PI) / 180);
  const xs = points.map((p) => p.lng * cos);
  const ys = points.map((p) => -p.lat);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  const scale = 36 / (Math.max(w, h) || 1);
  const at = (p: SavedPoint) =>
    `${((p.lng * cos - x0) * scale + (48 - w * scale) / 2).toFixed(1)} ${((-p.lat - y0) * scale + (48 - h * scale) / 2).toFixed(1)}`;
  return (
    <svg viewBox="0 0 48 48" className="h-14 w-14 shrink-0 rounded-2xl bg-surface-container-highest" aria-hidden>
      {points.length > 1 ? (
        <path
          d={segments(points).map((s) => `M${s.map(at).join("L")}`).join("")}
          fill="none"
          stroke="rgb(var(--steps))"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
}
