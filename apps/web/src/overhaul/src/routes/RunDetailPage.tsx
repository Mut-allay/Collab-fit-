import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Trash2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { formatClock, formatPace } from "@/lib/runMath";
import { deleteRun, getRun, type SavedRun } from "@/lib/runService";
import TopBar from "@/overhaul/src/components/TopBar";
import TrailMap, { MapCredit } from "@/overhaul/src/components/TrailMap";

export default function RunDetailPage() {
  const { id = "" } = useParams();
  const { currentUser } = useAuth();
  const uid = currentUser?.uid ?? "";
  const justFinished = Boolean((useLocation().state as { justFinished?: boolean } | null)?.justFinished);
  const { data: run, isLoading, isError } = useQuery({
    queryKey: ["run", uid, id],
    queryFn: () => getRun(uid, id),
    enabled: Boolean(uid && id),
    staleTime: Infinity,
  });

  return (
    <div className="min-h-screen bg-background pb-10 text-on-surface">
      <TopBar title={justFinished ? "Nice work" : "Your run"} back={justFinished ? "/dashboard" : "/steps"} />
      <main className="mx-auto max-w-xl space-y-4 px-5">
        {isLoading ? (
          <Loader2 className="mx-auto mt-20 h-8 w-8 animate-spin" aria-label="Loading" />
        ) : !run ? (
          <p className="tile text-on-surface-variant">
            {isError ? "Couldn't load this run. Check your internet and try again." : "This run isn't here any more."}
          </p>
        ) : (
          <Run run={run} uid={uid} />
        )}
      </main>
    </div>
  );
}

function Run({ run, uid }: { run: SavedRun; uid: string }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!window.confirm("Delete this run? You can't get it back.")) return;
    setBusy(true);
    try {
      await deleteRun(uid, run.id);
      await queryClient.invalidateQueries({ queryKey: ["runs"] });
      navigate("/steps", { replace: true });
    } catch {
      toast.error("Couldn't delete the run. Try again.");
      setBusy(false);
    }
  };

  return (
    <>
      <div className="relative isolate h-[46vh] min-h-[300px] overflow-hidden rounded-[26px] bg-surface-container-highest">
        {run.points.length > 1 ? (
          <TrailMap points={run.points} />
        ) : (
          <p className="grid h-full place-items-center px-8 text-center text-on-surface-variant">
            No trail for this one. Your phone didn't share its location.
          </p>
        )}
      </div>
      {run.points.length > 1 ? <MapCredit className="text-right" /> : null}

      <section className="tile">
        <p className="text-sm text-on-surface-variant">
          {run.startedAt.toLocaleString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "numeric",
            minute: "2-digit",
          })}
        </p>
        <p className="mt-1 font-headline text-[72px] leading-[0.95]">
          {(run.distanceMeters / 1000).toFixed(2)} <span className="text-3xl">km</span>
        </p>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          <Fact label="Time" value={formatClock(run.durationMs)} />
          <Fact label={run.stepsEstimated ? "Steps (estimate)" : "Steps"} value={run.steps.toLocaleString()} />
          <Fact label="Min per km" value={formatPace(run.durationMs, run.distanceMeters)} />
        </dl>
      </section>

      <p className="px-1 text-sm text-on-surface-variant">
        Only you can see this run. Ranks and battles use your steps from Google Health, so nothing is counted twice.
      </p>
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="inline-flex items-center gap-2 px-1 text-sm font-bold text-error disabled:opacity-60"
      >
        <Trash2 className="h-4 w-4" aria-hidden />
        {busy ? "Deleting…" : "Delete run"}
      </button>
    </>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[13px] text-on-surface-variant">{label}</dt>
      <dd className="font-headline text-3xl">{value}</dd>
    </div>
  );
}
