import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  type Timestamp,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface LatLng {
  lat: number;
  lng: number;
}

/** A jogging route someone drew on the map. */
export interface Trail {
  id: string;
  name: string;
  notes?: string;
  points: LatLng[];
  distanceMeters: number;
  /** The creator suggests this as a safe route. */
  safe: boolean;
  /** People who vouch the route is safe. */
  safeVoterIds: string[];
  createdBy: string;
  creatorName: string;
  createdAt?: Date;
}

export const HAZARD_CATEGORIES = {
  lighting: "Poor lighting",
  traffic: "Dangerous traffic",
  crime: "Crime / harassment",
  surface: "Bad surface",
  animals: "Stray animals",
  other: "Other",
} as const;

export type HazardCategory = keyof typeof HAZARD_CATEGORIES;

/** A danger spot someone pinned on the map. */
export interface Hazard {
  id: string;
  lat: number;
  lng: number;
  category: HazardCategory;
  note?: string;
  /** People who confirmed the danger is still there. */
  confirmIds: string[];
  createdBy: string;
  creatorName: string;
  createdAt?: Date;
}

// ─── Limits (mirrored in firestore.rules) ───────────────────────────────────

export const TRAIL_NAME_MAX = 60;
export const NOTE_MAX = 280;
export const HAZARD_NOTE_MAX = 140;
export const TRAIL_POINTS_MIN = 2;
export const TRAIL_POINTS_MAX = 200;
export const TRAIL_DISTANCE_MAX_M = 200_000;

// ─── Geometry ────────────────────────────────────────────────────────────────

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance between two points, in metres. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total length of a path, in metres. */
export function pathLengthMeters(points: LatLng[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineMeters(points[i - 1]!, points[i]!);
  }
  return total;
}

/** Shortest distance from a point to any vertex of a path, in metres. */
export function distanceToPathMeters(from: LatLng, points: LatLng[]): number {
  let best = Infinity;
  for (const p of points) best = Math.min(best, haversineMeters(from, p));
  return best;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(meters < 10_000 ? 1 : 0)} km`;
}

export function timeAgo(date: Date | undefined, now = new Date()): string {
  if (!date) return "just now";
  const mins = Math.floor((now.getTime() - date.getTime()) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString();
}

// ─── Validation ──────────────────────────────────────────────────────────────

export interface NewTrail {
  name: string;
  notes?: string;
  points: LatLng[];
  safe: boolean;
}

/** Returns an error message, or null when the trail can be saved. */
export function validateTrail(trail: NewTrail): string | null {
  const name = trail.name.trim();
  if (!name) return "Give the trail a name.";
  if (name.length > TRAIL_NAME_MAX) return `Keep the name under ${TRAIL_NAME_MAX} characters.`;
  if ((trail.notes ?? "").trim().length > NOTE_MAX)
    return `Keep the notes under ${NOTE_MAX} characters.`;
  if (trail.points.length < TRAIL_POINTS_MIN) return "Tap at least two points on the map.";
  if (trail.points.length > TRAIL_POINTS_MAX)
    return `A trail can have at most ${TRAIL_POINTS_MAX} points.`;
  if (pathLengthMeters(trail.points) > TRAIL_DISTANCE_MAX_M)
    return "That trail is longer than 200 km.";
  return null;
}

function isValidLatLng(p: LatLng): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lng >= -180 &&
    p.lng <= 180
  );
}

// ─── Firestore ───────────────────────────────────────────────────────────────

const LIVE_LIMIT = 300;

function toDate(value: unknown): Date | undefined {
  return value && typeof (value as Timestamp).toDate === "function"
    ? (value as Timestamp).toDate()
    : undefined;
}

export function subscribeTrails(
  onData: (trails: Trail[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, "trails"), orderBy("createdAt", "desc"), limit(LIVE_LIMIT));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ""),
            notes: data.notes ? String(data.notes) : undefined,
            points: Array.isArray(data.points) ? (data.points as LatLng[]) : [],
            distanceMeters: Number(data.distanceMeters ?? 0),
            safe: Boolean(data.safe),
            safeVoterIds: Array.isArray(data.safeVoterIds) ? data.safeVoterIds : [],
            createdBy: String(data.createdBy ?? ""),
            creatorName: String(data.creatorName ?? "A runner"),
            createdAt: toDate(data.createdAt),
          };
        })
      ),
    onError
  );
}

export function subscribeHazards(
  onData: (hazards: Hazard[]) => void,
  onError?: (err: Error) => void
) {
  const q = query(collection(db, "hazards"), orderBy("createdAt", "desc"), limit(LIVE_LIMIT));
  return onSnapshot(
    q,
    (snap) =>
      onData(
        snap.docs.map((d) => {
          const data = d.data();
          const category = (data.category in HAZARD_CATEGORIES ? data.category : "other") as HazardCategory;
          return {
            id: d.id,
            lat: Number(data.lat),
            lng: Number(data.lng),
            category,
            note: data.note ? String(data.note) : undefined,
            confirmIds: Array.isArray(data.confirmIds) ? data.confirmIds : [],
            createdBy: String(data.createdBy ?? ""),
            creatorName: String(data.creatorName ?? "A runner"),
            createdAt: toDate(data.createdAt),
          };
        })
      ),
    onError
  );
}

export async function createTrail(
  user: { uid: string; name: string },
  trail: NewTrail
): Promise<string> {
  const problem = validateTrail(trail);
  if (problem) throw new Error(problem);
  const points = trail.points.map((p) => ({ lat: p.lat, lng: p.lng }));
  if (!points.every(isValidLatLng)) throw new Error("Some points are off the map.");
  const notes = (trail.notes ?? "").trim();
  const ref = await addDoc(collection(db, "trails"), {
    name: trail.name.trim(),
    ...(notes ? { notes } : {}),
    points,
    distanceMeters: Math.round(pathLengthMeters(points)),
    safe: trail.safe,
    safeVoterIds: [],
    createdBy: user.uid,
    creatorName: user.name.slice(0, 80) || "A runner",
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

export async function createHazard(
  user: { uid: string; name: string },
  hazard: { lat: number; lng: number; category: HazardCategory; note?: string }
): Promise<string> {
  if (!isValidLatLng(hazard)) throw new Error("That spot is off the map.");
  if (!(hazard.category in HAZARD_CATEGORIES)) throw new Error("Pick what the danger is.");
  const note = (hazard.note ?? "").trim();
  if (note.length > HAZARD_NOTE_MAX)
    throw new Error(`Keep the note under ${HAZARD_NOTE_MAX} characters.`);
  const ref = await addDoc(collection(db, "hazards"), {
    lat: hazard.lat,
    lng: hazard.lng,
    category: hazard.category,
    ...(note ? { note } : {}),
    confirmIds: [],
    createdBy: user.uid,
    creatorName: user.name.slice(0, 80) || "A runner",
    createdAt: serverTimestamp(),
  });
  return ref.id;
}

/** Add or remove your "this trail is safe" vote. */
export function setTrailVouch(trailId: string, uid: string, vouch: boolean) {
  return updateDoc(doc(db, "trails", trailId), {
    safeVoterIds: vouch ? arrayUnion(uid) : arrayRemove(uid),
  });
}

/** Add or remove your "this danger is still there" confirmation. */
export function setHazardConfirm(hazardId: string, uid: string, confirm: boolean) {
  return updateDoc(doc(db, "hazards", hazardId), {
    confirmIds: confirm ? arrayUnion(uid) : arrayRemove(uid),
  });
}

export function deleteTrail(trailId: string) {
  return deleteDoc(doc(db, "trails", trailId));
}

export function deleteHazard(hazardId: string) {
  return deleteDoc(doc(db, "hazards", hazardId));
}
