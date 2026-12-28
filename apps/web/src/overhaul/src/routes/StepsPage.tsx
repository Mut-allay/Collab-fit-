import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useStepHistory } from "@/hooks/useStepHistory";
import {
  PERIODS,
  STEPS_GOAL,
  buildBars,
  formatDay,
  periodRange,
  periodTitle,
  platformName,
  summarize,
  syncStatus,
  type Bar,
  type DayEntry,
  type Period,
} from "@/lib/stepHistory";

const card = "bg-surface-container-low rounded-3xl p-6 border border-outline-variant/10";
const count = (n: number) => n.toLocaleString();

export default function StepsPage() {
  const { userProfile } = useAuth();
  const { today, days, logs, history, sync } = useStepHistory();
  const [period, setPeriod] = useState<Period>("W");
  const [back, setBack] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const connected = Boolean(userProfile?.googleFitConnected);

  const { start, end } = periodRange(period, back, today);
  const bars = useMemo(() => buildBars(period, start, end, days), [period, start, end, days]);
  const summary = useMemo(() => summarize(days, start, end), [days, start, end]);
  const earliest = useMemo(() => [...days.keys()].sort()[0], [days]);
  const selectedBar = bars.find((b) => b.key === selected);
  const longView = period === "6M" || period === "Y";

  const show = (nextPeriod: Period, nextBack: number) => {
    setPeriod(nextPeriod);
    setBack(nextBack);
    setSelected(null);
  };

  const handleSync = async () => {
    setIsSyncing(true);
    try {
      await sync();
      toast.success("Up to date with Google Health.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sync failed. Please try again.");
    } finally {
      setIsSyncing(false);
    }
  };

  const heading = selectedBar
    ? { value: selectedBar.value, unit: longView ? "steps a day" : "steps", note: selectedBar.name }
    : period === "D"
      ? { value: summary.daysWithData ? summary.steps : null, unit: "steps", note: "" }
      : {
          value: summary.average,
          unit: "steps a day",
          note: summary.daysWithData ? `Average. ${count(summary.steps)} steps in total` : "",
        };

  return (
    <div className="min-h-screen bg-background text-on-surface font-body pb-36">
      <header className="sticky top-0 w-full z-40 bg-background/70 backdrop-blur-2xl flex items-center gap-3 px-6 h-20 border-b border-outline-variant/10">
        <Link to="/dashboard" aria-label="Back to Home" className="p-2 -ml-2">
          <ArrowLeft className="w-6 h-6 text-primary-fixed" />
        </Link>
        <h1 className="font-headline font-black tracking-tighter uppercase text-2xl italic text-primary-fixed">
          Steps
        </h1>
      </header>

      <main className="pt-6 px-6 max-w-2xl mx-auto space-y-6">
        <div role="group" aria-label="Time period" className="flex rounded-2xl bg-surface-container p-1">
          {PERIODS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={id === period}
              onClick={() => show(id, 0)}
              className={`flex-1 rounded-xl py-3 font-headline text-sm font-bold ${
                id === period ? "bg-primary-container text-on-primary-fixed" : "text-on-surface-variant"
              }`}
            >
              {id}
            </button>
          ))}
        </div>

        <section className={card}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-label="Earlier"
              disabled={!earliest || start <= earliest}
              onClick={() => show(period, back + 1)}
              className="p-3 -ml-3 disabled:opacity-25"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h2 className="font-headline font-bold text-center">{periodTitle(period, start, end)}</h2>
            <button
              type="button"
              aria-label="Later"
              disabled={back === 0}
              onClick={() => show(period, back - 1)}
              className="p-3 -mr-3 disabled:opacity-25"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <div className="mt-3 min-h-[5.5rem]" aria-live="polite">
            <p className="font-headline font-black text-4xl">
              {logs.isLoading ? "…" : heading.value === null ? "No data" : count(heading.value)}
              {heading.value !== null && !logs.isLoading ? (
                <span className="ml-2 text-base font-semibold text-on-surface-variant">{heading.unit}</span>
              ) : null}
            </p>
            <p className="mt-1 text-sm text-on-surface-variant">{heading.note}</p>
          </div>

          {period === "D" ? (
            <GoalBar steps={summary.steps} />
          ) : (
            <Chart bars={bars} selected={selected} onSelect={setSelected} />
          )}

          <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-outline-variant/10 pt-5">
            <Stat label="Distance" value={`${(summary.distanceMeters / 1000).toFixed(1)} km`} />
            <Stat label="Calories" value={`${count(summary.calories)} kcal`} />
            {period === "D" ? (
              <Stat label="Goal" value={count(STEPS_GOAL)} />
            ) : (
              <Stat
                label="Best day"
                value={summary.best ? count(summary.best.steps) : "–"}
                note={summary.best ? formatDay(summary.best.date, { day: "numeric", month: "short" }) : undefined}
              />
            )}
          </dl>
        </section>

        {connected ? (
          <section className={`${card} space-y-4`}>
            <h2 className="font-headline text-xl font-bold">Sync check</h2>
            <dl className="space-y-3 text-sm">
              <CheckRow label="Newest steps in Google Health">
                {history.isLoading ? (
                  "Checking…"
                ) : history.data?.latest ? (
                  <>
                    {new Date(history.data.latest.time).toLocaleString(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                    {history.data.latest.platform ? ` from ${platformName(history.data.latest.platform)}` : ""}
                  </>
                ) : (
                  "Not available"
                )}
              </CheckRow>
              <CheckRow label="Last synced to Fit & Lit">{formatSyncTime(userProfile?.googleFitLastSync)}</CheckRow>
            </dl>
            <p className="text-sm text-on-surface-variant">
              On iPhone, steps go from Apple Health to Google Health, then here. If today looks low, open
              the Google Health app first, then sync.
            </p>
            <button
              type="button"
              onClick={() => void handleSync()}
              disabled={isSyncing}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-surface-container-highest py-4 font-headline text-sm font-bold text-primary disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`} />
              {isSyncing ? "Syncing…" : "Sync now"}
            </button>
          </section>
        ) : (
          <section className={`${card} space-y-3`}>
            <p className="text-sm text-on-surface-variant">Connect Google Health to see your steps here.</p>
            <Link to="/profile" className="inline-block font-headline font-bold text-primary">
              Go to your profile
            </Link>
          </section>
        )}

        {connected ? <HistoryNotice history={history} /> : null}

        <section className="space-y-3">
          <h2 className="font-headline text-xl font-bold">
            {period === "Y" ? "By month" : period === "6M" ? "By week" : "By day"}
          </h2>
          <ul className={`${card} !py-2 divide-y divide-outline-variant/10`}>
            {[...bars]
              .reverse()
              .filter((b) => b.start <= today)
              .map((bar) => (
                <BarRow key={bar.key} bar={bar} day={longView ? undefined : days.get(bar.key)} today={today} />
              ))}
          </ul>
          {longView ? (
            <p className="text-sm text-on-surface-variant">Average steps a day, counting days with data.</p>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function GoalBar({ steps }: { steps: number }) {
  const percent = Math.round((steps / STEPS_GOAL) * 100);
  return (
    <div>
      <div className="h-4 rounded-full bg-surface-container-highest overflow-hidden">
        <div className="h-full rounded-full bg-kinetic-gradient" style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <p className="mt-2 text-sm text-on-surface-variant">{percent}% of your daily goal</p>
    </div>
  );
}

function Chart({
  bars,
  selected,
  onSelect,
}: {
  bars: Bar[];
  selected: string | null;
  onSelect: (key: string | null) => void;
}) {
  const max = Math.max(STEPS_GOAL * 1.1, ...bars.map((b) => b.value ?? 0));
  const gap = bars.length > 14 ? "gap-[3px]" : "gap-2";
  return (
    <div>
      <p className="mb-3 flex items-center justify-end gap-2 text-[11px] text-on-surface-variant">
        <span className="w-5 border-t border-dashed border-on-surface-variant" aria-hidden />
        Goal {count(STEPS_GOAL)}
      </p>
      <div className="relative h-44">
        <div
          className="absolute inset-x-0 border-t border-dashed border-on-surface-variant/50"
          style={{ bottom: `${(STEPS_GOAL / max) * 100}%` }}
        />
        <div className={`absolute inset-0 flex ${gap}`}>
          {bars.map((b) => {
            const value = b.value ?? 0;
            const color =
              selected === b.key
                ? "bg-on-surface"
                : value >= STEPS_GOAL
                  ? "bg-primary-container"
                  : "bg-primary-container/45";
            return (
              <button
                key={b.key}
                type="button"
                aria-label={`${b.name}: ${b.value === null ? "no data" : `${count(b.value)} steps`}`}
                aria-pressed={selected === b.key}
                onClick={() => onSelect(selected === b.key ? null : b.key)}
                className="flex-1 min-w-0 h-full flex items-end"
              >
                <span
                  className={`block w-full rounded-t-md ${color}`}
                  style={{ height: `${(value / max) * 100}%`, minHeight: b.value === null ? 0 : 3 }}
                />
              </button>
            );
          })}
        </div>
      </div>
      <div className={`mt-2 flex ${gap}`} aria-hidden>
        {bars.map((b) => (
          <span key={b.key} className="flex-1 min-w-0 flex justify-center text-[11px] text-on-surface-variant whitespace-nowrap">
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-on-surface-variant">{label}</dt>
      <dd className="mt-1 font-headline font-bold">
        {value}
        {note ? <span className="block text-xs font-normal text-on-surface-variant">{note}</span> : null}
      </dd>
    </div>
  );
}

function CheckRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-on-surface-variant">{label}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  );
}

function BarRow({ bar, day, today }: { bar: Bar; day?: DayEntry; today: string }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-bold">{bar.name}</p>
        {day ? <DayStatus date={bar.key} day={day} today={today} /> : null}
      </div>
      <p className="font-headline font-bold whitespace-nowrap">
        {bar.value === null ? <span className="text-on-surface-variant font-normal">No data</span> : count(bar.value)}
      </p>
    </li>
  );
}

function DayStatus({ date, day, today }: { date: string; day: DayEntry; today: string }) {
  const status = syncStatus(date, day, today);
  const typedIn = day.google?.manualSteps;
  return (
    <p className="text-xs text-on-surface-variant">
      {status === "synced" ? (
        <span className="inline-flex items-center gap-1">
          <Check className="w-3 h-3 text-primary-fixed" aria-hidden />
          Synced
        </span>
      ) : status === "behind" ? (
        <span className="text-secondary">Google Health has {count(day.google!.steps)}. Tap Sync now.</span>
      ) : status === "missing" ? (
        <span className="text-secondary">Not synced to Fit & Lit yet. Tap Sync now.</span>
      ) : (
        "From Google Health, not counted in competitions"
      )}
      {typedIn ? `. ${count(typedIn)} typed-in steps left out` : ""}
    </p>
  );
}

function HistoryNotice({ history }: { history: ReturnType<typeof useStepHistory>["history"] }) {
  if (history.isLoading) {
    return (
      <p className="flex items-center gap-2 text-sm text-on-surface-variant" role="status">
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        Getting your older steps from Google Health. The first time can take a minute.
      </p>
    );
  }
  if (!history.isError && history.data?.complete !== false) return null;
  return (
    <div className="text-sm text-on-surface-variant" role="status">
      {history.isError
        ? "Couldn't load your older steps, so only recently synced days are shown."
        : "Some of your older steps are still missing."}{" "}
      <button
        type="button"
        onClick={() => void history.refetch()}
        disabled={history.isFetching}
        className="py-2 font-bold text-primary disabled:opacity-60"
      >
        {history.isFetching ? "Loading…" : "Try again"}
      </button>
    </div>
  );
}

function formatSyncTime(value: unknown): string {
  const date =
    value instanceof Date
      ? value
      : typeof (value as { toDate?: () => Date } | null)?.toDate === "function"
        ? (value as { toDate: () => Date }).toDate()
        : null;
  return date ? date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not yet";
}
