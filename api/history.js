/**
 * Older daily activity, for the steps history page only.
 *
 * Kept in `activityHistory/{uid}` (one document, backend-only) and never in
 * `dailyActivityLogs`, so steps from before someone connected can't change
 * team, battle or company scores.
 */
import { addDays, fetchHistoryChunk } from './googleHealth.js';

export const HISTORY_DAYS = 400;
/** Google allows at most 90 days per daily roll-up request. */
const CHUNK_DAYS = 90;
/** Phones and watches can upload late, so recent days are read again. */
const RECENT_DAYS = 14;

const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * Brings `stored` ({ days, from, through, latest } or null) up to date.
 * `through` is the UTC date of the last refresh. If Google fails part-way
 * through the older days, what was read is returned and the next call
 * carries on from `from`.
 */
export async function refreshHistory(request, stored, today) {
  const target = addDays(today, -HISTORY_DAYS);
  const end = addDays(today, 2); // users ahead of UTC still get "today"
  let state = { days: {}, from: end, latest: null };

  const read = async (start, stop) => {
    const chunk = await fetchHistoryChunk(request, start, stop);
    for (let d = start; d < stop; d = addDays(d, 1)) delete state.days[d];
    Object.assign(state.days, chunk.days);
    if (chunk.latest && (!state.latest || chunk.latest.time > state.latest.time)) {
      state.latest = chunk.latest;
    }
  };

  const gap = stored?.through ? daysBetween(stored.through, today) : Infinity;
  if (stored && gap <= CHUNK_DAYS - RECENT_DAYS - 2) {
    state = { days: { ...stored.days }, from: stored.from, latest: stored.latest ?? null };
    const recent = addDays(today, -(RECENT_DAYS + gap));
    await read(recent, end);
    if (recent < state.from) state.from = recent;
  }

  while (state.from > target) {
    const wanted = addDays(state.from, -CHUNK_DAYS);
    const start = wanted < target ? target : wanted;
    try {
      await read(start, state.from);
    } catch (err) {
      if (state.from === end) throw err; // nothing read at all
      break;
    }
    state.from = start;
  }

  for (const date of Object.keys(state.days)) if (date < target) delete state.days[date];
  return { ...state, through: today, complete: state.from <= target };
}
