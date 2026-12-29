/** The sums behind a tracked run. No browser APIs in here, so it can be tested. */
import { haversineMeters, type LatLng } from "@/lib/mapService";

/** A place on the trail. `gap` marks the first point after a pause. */
export type RunPoint = LatLng & { t: number; gap?: true };

export type Fix = LatLng & { accuracy: number; t: number };

/** Worse fixes than this (metres) can be a street away, so they're ignored. */
const MAX_ACCURACY_M = 35;
/** GPS wanders a few metres while you stand still. */
const MIN_MOVE_M = 5;
/** About 43 km/h. Anything faster is a GPS jump, or a car. */
const MAX_SPEED_MPS = 12;
/** Average walking stride, used only when the phone can't count steps. */
const STRIDE_M = 0.76;

/** Adds a GPS fix to the trail, or returns null if it should be ignored. */
export function addFix(
  points: RunPoint[],
  fix: Fix,
  afterPause: boolean
): { point: RunPoint; metres: number } | null {
  if (!(fix.accuracy <= MAX_ACCURACY_M)) return null;
  const here = { lat: fix.lat, lng: fix.lng, t: fix.t };
  const last = points[points.length - 1];
  if (!last) return { point: here, metres: 0 };
  if (afterPause) return { point: { ...here, gap: true }, metres: 0 };
  const metres = haversineMeters(last, fix);
  if (metres < Math.max(MIN_MOVE_M, fix.accuracy / 2)) return null;
  const seconds = (fix.t - last.t) / 1000;
  if (seconds <= 0 || metres / seconds > MAX_SPEED_MPS) return null;
  return { point: here, metres };
}

/** Splits a trail at its pauses, so no line is drawn across them. */
export function segments<P extends { gap?: boolean }>(points: P[]): P[][] {
  const out: P[][] = [];
  for (const p of points) {
    if (p.gap || out.length === 0) out.push([]);
    out[out.length - 1]!.push(p);
  }
  return out;
}

/** Distance from p to the line a–b in metres; flat-earth is fine at this scale. */
function offLine(p: LatLng, a: LatLng, b: LatLng): number {
  const k = 111_320;
  const cos = Math.cos((a.lat * Math.PI) / 180);
  const x = (q: LatLng) => (q.lng - a.lng) * k * cos;
  const y = (q: LatLng) => (q.lat - a.lat) * k;
  const len2 = x(b) ** 2 + y(b) ** 2;
  const along = len2 ? Math.min(1, Math.max(0, (x(p) * x(b) + y(p) * y(b)) / len2)) : 0;
  return Math.hypot(x(p) - along * x(b), y(p) - along * y(b));
}

function simplify<P extends LatLng>(line: P[], tolerance: number): P[] {
  if (line.length < 3) return line;
  const keep = new Set([0, line.length - 1]);
  const stack: [number, number][] = [[0, line.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    let worst = tolerance;
    let at = -1;
    for (let i = from + 1; i < to; i++) {
      const d = offLine(line[i]!, line[from]!, line[to]!);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at > 0) {
      keep.add(at);
      stack.push([from, at], [at, to]);
    }
  }
  return line.filter((_, i) => keep.has(i));
}

/** Drops points that don't change the shape until at most `max` are left. */
export function thinTrail(points: RunPoint[], max = 500): RunPoint[] {
  let out = points;
  for (let tolerance = 2; out.length > max && tolerance < 2000; tolerance *= 2) {
    out = segments(points).flatMap((s) => simplify(s, tolerance));
  }
  return out.length > max ? out.slice(0, max) : out;
}

export const estimateSteps = (metres: number) => Math.round(metres / STRIDE_M);

/** 65_000 → "1:05"; an hour or more → "1:02:03". */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(s % 60)}` : `${m}:${two(s % 60)}`;
}

/** Minutes per kilometre, or a dash until there's enough distance to tell. */
export function formatPace(ms: number, metres: number): string {
  if (metres < 50 || ms <= 0) return "–";
  const perKm = ms / (metres / 1000);
  return perKm >= 60 * 60_000 ? "–" : formatClock(perKm);
}

/**
 * Counts steps from the phone's motion sensor: each footfall is a bump in the
 * overall force. Bumps only count once four come in a steady rhythm, so picking
 * the phone up doesn't add steps.
 */
export class StepDetector {
  private gravity = 9.81;
  private smooth = 0;
  private armed = true;
  private lastBump = -Infinity;
  private streak = 0;

  /** `force` in m/s² including gravity. Returns how many steps to add. */
  push(force: number, timeMs: number): number {
    this.gravity += (force - this.gravity) * 0.03;
    this.smooth += (force - this.gravity - this.smooth) * 0.35;
    if (this.smooth < 0.2) this.armed = true;
    if (!this.armed || this.smooth < 0.9) return 0;
    const since = timeMs - this.lastBump;
    if (since < 240) return 0;
    this.armed = false;
    this.lastBump = timeMs;
    this.streak = since < 1500 ? this.streak + 1 : 1;
    if (this.streak < 4) return 0;
    return this.streak === 4 ? 4 : 1;
  }
}
