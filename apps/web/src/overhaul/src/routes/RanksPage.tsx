import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { getRanks, type Board, type RankMetric, type Ranks } from "@/lib/ranks";
import Photo from "@/overhaul/src/components/Photo";
import TopBar from "@/overhaul/src/components/TopBar";

const VIEWS = [
  { id: "everyone", label: "Everyone" },
  { id: "team", label: "My team" },
  { id: "work", label: "At work" },
] as const;
type View = (typeof VIEWS)[number]["id"];

const UNIT: Record<RankMetric, string> = { steps: "steps", calories: "kcal" };

export default function RanksPage() {
  const { currentUser } = useAuth();
  const [params, setParams] = useSearchParams();
  const view = VIEWS.find((v) => v.id === params.get("view"))?.id ?? "everyone";
  const [metric, setMetric] = useState<RankMetric>("steps");
  const { data, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["ranks", currentUser?.uid, metric],
    queryFn: async () => getRanks(await currentUser!.getIdToken(), metric),
    enabled: Boolean(currentUser),
    staleTime: 5 * 60_000,
    placeholderData: keepPreviousData,
  });

  const boards: Record<View, Board | null | undefined> = {
    everyone: data?.everyone,
    team: data?.team,
    work: data?.company,
  };
  const month = new Date().toLocaleDateString(undefined, { month: "long" });

  return (
    <div className="relative min-h-screen bg-surface-container-low pb-32 text-on-surface">
      <div className="absolute inset-x-0 top-0 h-[430px]">
        <Photo name="finish" at="56% 32%" move="in" className="shade" />
      </div>
      <TopBar title="Ranks" overPhoto />

      <div className="relative z-10 mx-auto max-w-xl px-5 text-white">
        <Headline board={boards[view]} view={view} month={month} loading={!data && !isError} />
        <div role="tablist" aria-label="Who to compare with" className="mt-6 grid grid-cols-3 gap-2 pb-5">
          {VIEWS.map(({ id, label }) => {
            const board = boards[id];
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={id === view}
                onClick={() => setParams({ view: id }, { replace: true })}
                className={`rounded-[20px] px-3 py-3 text-left ${
                  id === view ? "bg-primary-container text-on-primary-container" : "bg-black/40 text-white backdrop-blur-xl"
                }`}
              >
                <span className="block text-[13px] font-bold">{label}</span>
                <span className="block font-headline text-3xl">
                  {board?.rank ? `#${board.rank}` : "–"}
                  {board?.rank ? <span className="text-lg"> of {board.of.toLocaleString()}</span> : null}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <main className="sheet mx-auto max-w-xl space-y-8">
        {isError && !data ? (
          <div className="space-y-3">
            <p>{error instanceof Error ? error.message : "Couldn't load the ranks."}</p>
            <button type="button" onClick={() => void refetch()} disabled={isFetching} className="btn">
              Try again
            </button>
          </div>
        ) : !data ? (
          <Loader2 className="mx-auto h-8 w-8 animate-spin" aria-label="Loading ranks" />
        ) : (
          <>
            <div role="group" aria-label="Rank by" className="flex gap-1 rounded-full bg-surface-container-highest p-1">
              {(["steps", "calories"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={m === metric}
                  onClick={() => setMetric(m)}
                  className={`flex-1 rounded-full text-sm font-bold ${m === metric ? "bg-surface-container-low" : "text-on-surface-variant"}`}
                >
                  {m === "steps" ? "Steps" : "Calories"}
                </button>
              ))}
            </div>
            <Tables view={view} data={data} metric={metric} month={month} />
            <p className="text-[13px] text-on-surface-variant">
              Counts synced steps for {month}. Updated{" "}
              {new Date(data.updatedAt).toLocaleTimeString(undefined, { timeStyle: "short" })}. New steps can take 10
              minutes to show.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

function Headline({ board, view, month, loading }: { board: Board | null | undefined; view: View; month: string; loading: boolean }) {
  const place = view === "everyone" ? "in Fit & Lit" : view === "team" ? "in your team" : "at work";
  if (loading) return <p className="pt-10 font-headline text-5xl">Working out your rank…</p>;
  if (!board?.rank)
    return (
      <p className="pt-8 font-headline text-5xl">
        {board === null ? (view === "team" ? "No team yet" : "No company yet") : `No rank yet in ${month}`}
      </p>
    );
  return (
    <div className="pt-2">
      <p className="font-headline text-[110px] leading-[0.85]">#{board.rank}</p>
      <p className="mt-2 text-lg font-bold">
        {place} for {month}
      </p>
    </div>
  );
}

function Tables({ view, data, metric, month }: { view: View; data: Ranks; metric: RankMetric; month: string }) {
  if (view === "everyone") return <Table title="Everyone" board={data.everyone} metric={metric} />;
  if (view === "team")
    return data.team ? (
      <>
        <Table title={data.team.name} board={data.team} metric={metric} />
        <Table title={groupTitle("Your team is", data.teams, `Teams in ${month}`)} groups board={data.teams} metric={metric} />
      </>
    ) : (
      <>
        <Empty text="Join a team to see where you stand in it." to="/teams" action="Find a team" />
        <Table title="Teams" groups board={data.teams} metric={metric} />
      </>
    );
  return data.company ? (
    <>
      <Table title={data.company.name} board={data.company} metric={metric} />
      <Table
        title={groupTitle("Your company is", data.companies, "Companies")}
        note={`Average ${UNIT[metric]} per person, so size doesn't matter.`}
        groups board={data.companies}
        metric={metric}
      />
    </>
  ) : (
    <Empty text="Join your company to see where you stand at work." to="/corporate" action="Join your company" />
  );
}

const groupTitle = (lead: string, board: Board, fallback: string) =>
  board.rank ? `${lead} #${board.rank} of ${board.of}` : fallback;

function Empty({ text, to, action }: { text: string; to: string; action: string }) {
  return (
    <div className="space-y-4">
      <p>{text}</p>
      <Link to={to} className="btn">
        {action}
      </Link>
    </div>
  );
}

function Table({
  title,
  note,
  board,
  metric,
  groups = false,
}: {
  title: string;
  note?: string;
  board: Board;
  metric: RankMetric;
  /** Rows are teams or companies, not people. */
  groups?: boolean;
}) {
  const top = Math.max(1, ...board.rows.map((r) => r.score));
  return (
    <section>
      <h2 className="break-words font-headline text-4xl">{title}</h2>
      {note ? <p className="mt-1 text-sm text-on-surface-variant">{note}</p> : null}
      {board.ahead ? (
        <p className="mt-1 text-sm text-on-surface-variant">
          <b className="text-on-surface">
            {board.ahead.gap.toLocaleString()} {UNIT[metric]}
          </b>{" "}
          to catch {board.ahead.name}
        </p>
      ) : board.rank === 1 ? (
        <p className="mt-1 text-sm text-on-surface-variant">Out in front. Keep it that way.</p>
      ) : null}
      {board.rows.length === 0 ? (
        <p className="mt-3 text-sm text-on-surface-variant">Nobody's on the board yet this month.</p>
      ) : (
        <ol className="mt-3">
          {board.rows.map((row, i) => (
            <li
              key={`${row.rank}-${i}`}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${row.me ? "bg-primary-container/25" : ""} ${
                i > 0 && row.rank > board.rows[i - 1]!.rank + 1 && i >= 10 ? "mt-3 border-t border-outline/30" : ""
              }`}
            >
              <span className="w-9 font-headline text-3xl">{row.rank}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {row.name}
                  {row.me ? (groups ? " (yours)" : " (you)") : ""}
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-surface-container-highest">
                  <span className="block h-full rounded-full bg-steps" style={{ width: `${(row.score / top) * 100}%` }} />
                </span>
              </span>
              <span className="font-bold tabular-nums">{row.score.toLocaleString()}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
