/** Saved runs, private to the runner: users/{uid}/runs/{runId}. */
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  type DocumentSnapshot,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { LatLng } from "@/lib/mapService";

export type SavedPoint = LatLng & { gap?: true };

export interface SavedRun {
  id: string;
  startedAt: Date;
  /** Moving time, without pauses. */
  durationMs: number;
  distanceMeters: number;
  steps: number;
  /** True when steps were worked out from distance because the phone couldn't count them. */
  stepsEstimated: boolean;
  points: SavedPoint[];
}

const RUNS_SHOWN = 50;
const runsOf = (uid: string) => collection(db, "users", uid, "runs");

function toRun(snap: DocumentSnapshot): SavedRun {
  const data = snap.data() ?? {};
  return {
    id: snap.id,
    startedAt: data.startedAt instanceof Timestamp ? data.startedAt.toDate() : new Date(0),
    durationMs: Number(data.durationMs) || 0,
    distanceMeters: Number(data.distanceMeters) || 0,
    steps: Number(data.steps) || 0,
    stepsEstimated: Boolean(data.stepsEstimated),
    points: Array.isArray(data.points) ? (data.points as SavedPoint[]) : [],
  };
}

/** Saving again with the same id replaces the run, so a retry never makes two. */
export async function saveRun(uid: string, run: SavedRun): Promise<void> {
  const { id, points, startedAt, ...rest } = run;
  await setDoc(doc(runsOf(uid), id), {
    ...rest,
    startedAt: Timestamp.fromDate(startedAt),
    points: points.map(({ lat, lng, gap }) => (gap ? { lat, lng, gap } : { lat, lng })),
  });
}

export async function getRuns(uid: string): Promise<SavedRun[]> {
  const snap = await getDocs(query(runsOf(uid), orderBy("startedAt", "desc"), limit(RUNS_SHOWN)));
  return snap.docs.map(toRun);
}

export async function getRun(uid: string, id: string): Promise<SavedRun | null> {
  const snap = await getDoc(doc(runsOf(uid), id));
  return snap.exists() ? toRun(snap) : null;
}

export const deleteRun = (uid: string, id: string) => deleteDoc(doc(runsOf(uid), id));
