import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MapContainer,
  TileLayer,
  Polyline,
  CircleMarker,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLngBoundsExpression } from "leaflet";
import { toast } from "sonner";
import {
  AlertTriangle,
  Crosshair,
  Loader2,
  Route,
  ShieldCheck,
  Trash2,
  Undo2,
  X,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  HAZARD_CATEGORIES,
  HAZARD_NOTE_MAX,
  NOTE_MAX,
  TRAIL_NAME_MAX,
  createHazard,
  createTrail,
  deleteHazard,
  deleteTrail,
  distanceToPathMeters,
  formatDistance,
  pathLengthMeters,
  setHazardConfirm,
  setTrailVouch,
  subscribeHazards,
  subscribeTrails,
  timeAgo,
  validateTrail,
  type Hazard,
  type HazardCategory,
  type LatLng,
  type Trail,
} from "@/lib/mapService";

type Mode = "browse" | "draw" | "flag";
type Selection = { kind: "trail"; id: string } | { kind: "hazard"; id: string } | null;

// CARTO needs a (free) key; without one it stamps "API KEY REQUIRED" on the map.
const CARTO_KEY = import.meta.env.VITE_CARTO_API_KEY as string | undefined;
const TILE_URL =
  "https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}{r}.png" +
  (CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : "");

const WORLD_CENTER: [number, number] = [20, 0];
const LIME = "#cafd00";
const DANGER = "#ff7351";
const TRAIL_GREY = "#a0a7b5";

// ─── Map helpers ─────────────────────────────────────────────────────────────

function MapClicks({ onClick }: { onClick: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onClick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function TrackCenter({ onMove }: { onMove: (p: LatLng) => void }) {
  const map = useMapEvents({
    moveend: () => {
      const c = map.getCenter();
      onMove({ lat: c.lat, lng: c.lng });
    },
  });
  return null;
}

/** Moves the map when `target` changes. */
type ViewTarget = {
  bounds?: LatLngBoundsExpression;
  center?: LatLng;
  zoom?: number;
  /** Jump instead of animating (first placement). */
  jump?: boolean;
  key: number;
};

function FlyTo({ target }: { target: ViewTarget | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    if (target.bounds) {
      // Keep the route clear of the floating buttons and the bottom card.
      const opts = { paddingTopLeft: [32, 120] as [number, number], paddingBottomRight: [32, 340] as [number, number], maxZoom: 16 };
      if (target.jump) map.fitBounds(target.bounds, opts);
      else map.flyToBounds(target.bounds, opts);
    } else if (target.center) {
      const c: [number, number] = [target.center.lat, target.center.lng];
      if (target.jump) map.setView(c, target.zoom ?? 15);
      else map.flyTo(c, target.zoom ?? 15);
    }
  }, [target, map]);
  return null;
}

/** Scrolls the map so a point isn't hidden under the top buttons or the bottom panel. */
function KeepVisible({ point }: { point: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.panInside([point.lat, point.lng], { paddingTopLeft: [24, 130], paddingBottomRight: [24, 560] });
  }, [point, map]);
  return null;
}

function boundsOf(points: LatLng[]): LatLngBoundsExpression {
  return points.map((p) => [p.lat, p.lng] as [number, number]);
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function MapPage() {
  const { currentUser, userProfile } = useAuth();
  const uid = currentUser?.uid ?? "";
  const myName = userProfile?.displayName || currentUser?.displayName || "A runner";

  const [trails, setTrails] = useState<Trail[]>([]);
  const [hazards, setHazards] = useState<Hazard[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>("browse");
  const [draft, setDraft] = useState<LatLng[]>([]);
  const [showSave, setShowSave] = useState(false);
  const [pendingHazard, setPendingHazard] = useState<LatLng | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [safeOnly, setSafeOnly] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const [center, setCenter] = useState<LatLng>({ lat: WORLD_CENTER[0], lng: WORLD_CENTER[1] });
  const [me, setMe] = useState<LatLng | null>(null);
  const [flyTarget, setFlyTarget] = useState<ViewTarget | null>(null);
  const [locating, setLocating] = useState(false);
  const [placedInitialView, setPlacedInitialView] = useState(false);
  const placedRef = useRef(false);

  // Live data
  useEffect(() => {
    const onError = () => setLoadError("Couldn't load the map data. Check your connection.");
    const offTrails = subscribeTrails(setTrails, onError);
    const offHazards = subscribeHazards(setHazards, onError);
    return () => {
      offTrails();
      offHazards();
    };
  }, []);

  const locate = (quiet = false) => {
    if (!("geolocation" in navigator)) {
      if (!quiet) toast.error("Your browser can't share your location.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(here);
        setFlyTarget({ center: here, zoom: 15, jump: !placedRef.current, key: Date.now() });
        placedRef.current = true;
        setPlacedInitialView(true);
        setLocating(false);
      },
      () => {
        setLocating(false);
        if (!quiet) toast.error("Couldn't get your location. Allow location access and try again.");
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 }
    );
  };

  // Start near the user; fall back to the trails people have made.
  useEffect(() => {
    locate(true);
  }, []);

  useEffect(() => {
    if (placedInitialView || trails.length === 0) return;
    const t = setTimeout(() => {
      if (placedRef.current) return;
      setFlyTarget({ bounds: boundsOf(trails.flatMap((t) => t.points)), jump: true, key: Date.now() });
      placedRef.current = true;
      setPlacedInitialView(true);
    }, 1500);
    return () => clearTimeout(t);
  }, [trails, placedInitialView]);

  const visibleTrails = useMemo(
    () => (safeOnly ? trails.filter((t) => t.safe || t.safeVoterIds.length > 0) : trails),
    [trails, safeOnly]
  );

  const nearby = useMemo(() => {
    const from = me ?? center;
    return [...visibleTrails]
      .map((t) => ({ trail: t, away: distanceToPathMeters(from, t.points) }))
      .sort((a, b) => a.away - b.away)
      .slice(0, 20);
  }, [visibleTrails, me, center]);

  const selectedTrail = selection?.kind === "trail" ? trails.find((t) => t.id === selection.id) : undefined;
  const selectedHazard = selection?.kind === "hazard" ? hazards.find((h) => h.id === selection.id) : undefined;

  const handleMapClick = (p: LatLng) => {
    if (mode === "draw") {
      setDraft((d) => (d.length >= 200 ? d : [...d, p]));
    } else if (mode === "flag") {
      setPendingHazard(p);
    } else {
      setSelection(null);
    }
  };

  const switchMode = (next: Mode) => {
    setSelection(null);
    setPendingHazard(null);
    if (next !== "draw") {
      setDraft([]);
      setShowSave(false);
    }
    setMode((m) => (m === next ? "browse" : next));
  };

  const draftLength = pathLengthMeters(draft);

  return (
    <div className="h-[100dvh] flex flex-col bg-background text-on-surface font-body overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 z-20 bg-background/80 backdrop-blur-2xl flex justify-between items-center px-6 h-20 border-b border-outline-variant/10">
        <div>
          <h1 className="font-headline font-black tracking-tighter uppercase text-2xl italic text-primary-fixed leading-none">
            Trail Map
          </h1>
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
            {trails.length} trails · {hazards.length} danger spots
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSafeOnly((v) => !v)}
          aria-pressed={safeOnly}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-label text-[10px] font-bold uppercase tracking-widest border transition-colors ${
            safeOnly
              ? "bg-primary-container text-on-primary-container border-transparent"
              : "bg-surface-container-high text-on-surface-variant border-outline-variant/20"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Safe only
        </button>
      </header>

      <main className="relative flex-1 min-h-0 isolate">
        {/* Map */}
        <div className={`absolute inset-0 z-0 ${mode !== "browse" ? "cursor-crosshair" : ""}`}>
          <MapContainer
            center={WORLD_CENTER}
            zoom={2}
            minZoom={2}
            worldCopyJump
            zoomControl={false}
            attributionControl={false}
            className="w-full h-full bg-surface-container-lowest"
            style={{ background: "#0e0e0e" }}
          >
            <TileLayer
              url={TILE_URL}
              subdomains="abcd"
              maxZoom={19}
            />
            <MapClicks onClick={handleMapClick} />
            <TrackCenter onMove={setCenter} />
            <FlyTo target={flyTarget} />
            <KeepVisible point={pendingHazard} />

            {visibleTrails.map((t) => {
              const isSafe = t.safe || t.safeVoterIds.length > 0;
              const isSelected = selectedTrail?.id === t.id;
              return (
                <Polyline
                  key={`${t.id}-${mode === "browse"}`}
                  interactive={mode === "browse"}
                  bubblingMouseEvents={false}
                  positions={t.points.map((p) => [p.lat, p.lng] as [number, number])}
                  pathOptions={{
                    color: isSafe ? LIME : TRAIL_GREY,
                    weight: isSelected ? 8 : 5,
                    opacity: isSelected ? 1 : 0.8,
                    dashArray: isSafe ? undefined : "8 8",
                  }}
                  eventHandlers={{ click: () => setSelection({ kind: "trail", id: t.id }) }}
                />
              );
            })}

            {hazards.map((h) => (
              <CircleMarker
                key={`${h.id}-${mode === "browse"}`}
                interactive={mode === "browse"}
                bubblingMouseEvents={false}
                center={[h.lat, h.lng]}
                radius={selectedHazard?.id === h.id ? 13 : 10}
                pathOptions={{ color: DANGER, fillColor: DANGER, fillOpacity: 0.55, weight: 3 }}
                eventHandlers={{ click: () => setSelection({ kind: "hazard", id: h.id }) }}
              />
            ))}

            {draft.length > 0 && (
              <Polyline
                interactive={false}
                positions={draft.map((p) => [p.lat, p.lng] as [number, number])}
                pathOptions={{ color: LIME, weight: 5, dashArray: "2 10", lineCap: "round" }}
              />
            )}
            {draft.map((p, i) => (
              <CircleMarker
                key={`d${i}`}
                interactive={false}
                center={[p.lat, p.lng]}
                radius={i === 0 ? 7 : 5}
                pathOptions={{ color: LIME, fillColor: i === 0 ? LIME : "#0e0e0e", fillOpacity: 1, weight: 2 }}
              />
            ))}

            {pendingHazard && (
              <CircleMarker
                interactive={false}
                center={[pendingHazard.lat, pendingHazard.lng]}
                radius={12}
                pathOptions={{ color: DANGER, fillColor: DANGER, fillOpacity: 0.25, weight: 2, dashArray: "4 4" }}
              />
            )}

            {me && (
              <CircleMarker
                interactive={false}
                center={[me.lat, me.lng]}
                radius={8}
                pathOptions={{ color: "#ffffff", fillColor: "#4c8dff", fillOpacity: 1, weight: 3 }}
              />
            )}
          </MapContainer>
        </div>

        {/* Floating controls */}
        <div className="absolute top-4 left-4 right-4 z-[500] max-w-xl mx-auto space-y-3 pointer-events-none">
          <div className="flex gap-3 pointer-events-auto">
            <button
              type="button"
              onClick={() => switchMode("draw")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-headline font-black text-xs uppercase tracking-widest shadow-lg transition-all ${
                mode === "draw"
                  ? "bg-kinetic-gradient text-on-primary-fixed"
                  : "bg-surface-container-high/90 backdrop-blur-md text-on-surface"
              }`}
            >
              <Route className="w-4 h-4" />
              {mode === "draw" ? "Drawing…" : "Create trail"}
            </button>
            <button
              type="button"
              onClick={() => switchMode("flag")}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl font-headline font-black text-xs uppercase tracking-widest shadow-lg transition-all ${
                mode === "flag"
                  ? "bg-error text-on-error"
                  : "bg-surface-container-high/90 backdrop-blur-md text-on-surface"
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              {mode === "flag" ? "Tap the spot…" : "Pin danger"}
            </button>
          </div>

          {loadError && (
            <div className="pointer-events-auto bg-error/15 border border-error/30 text-error rounded-2xl px-4 py-3 text-sm">
              {loadError}
            </div>
          )}

        </div>

        {/* Locate me */}
        {mode === "browse" && !selection && (
        <button
          type="button"
          onClick={() => locate()}
          aria-label="Show my location"
          className="absolute right-4 bottom-[200px] z-[500] w-12 h-12 rounded-2xl bg-surface-container-high/95 backdrop-blur-md shadow-xl flex items-center justify-center text-primary"
        >
          {locating ? <Loader2 className="w-5 h-5 animate-spin" /> : <Crosshair className="w-5 h-5" />}
        </button>
        )}

        {/* Bottom sheet */}
        <div className="absolute bottom-0 left-0 right-0 z-[500] pb-[104px] pointer-events-none">
          <div className="max-w-3xl mx-auto px-4 pointer-events-auto">
            <p className="text-right text-[9px] text-on-surface-variant/70 mb-1 pr-2">
              Map ©{" "}
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
                OpenStreetMap
              </a>{" "}
              contributors ©{" "}
              <a href="https://carto.com/attributions" target="_blank" rel="noreferrer" className="underline">
                CARTO
              </a>
            </p>
          <AnimatePresence>
            {mode === "draw" && !showSave && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-surface-container-high/95 backdrop-blur-xl rounded-2xl p-4 shadow-2xl border border-outline-variant/10"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-headline font-black text-lg leading-none">
                      {formatDistance(draftLength)}
                    </p>
                    <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
                      {draft.length === 0
                        ? "Tap the map to plot your route"
                        : `${draft.length} point${draft.length === 1 ? "" : "s"}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-label="Undo last point"
                      disabled={draft.length === 0}
                      onClick={() => setDraft((d) => d.slice(0, -1))}
                      className="w-10 h-10 rounded-xl bg-surface-container-highest flex items-center justify-center disabled:opacity-40"
                    >
                      <Undo2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={draft.length < 2}
                      onClick={() => setShowSave(true)}
                      className="px-5 h-10 rounded-xl bg-kinetic-gradient text-on-primary-fixed font-headline font-black text-xs uppercase tracking-widest disabled:opacity-40"
                    >
                      Save
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mode === "draw" && showSave && (
              <SaveTrailPanel
                points={draft}
                onCancel={() => setShowSave(false)}
                onSave={async (values) => {
                  const id = await createTrail({ uid, name: myName }, { ...values, points: draft });
                  toast.success("Trail saved. Thanks for mapping it!");
                  setDraft([]);
                  setShowSave(false);
                  setMode("browse");
                  setSelection({ kind: "trail", id });
                }}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {mode === "flag" && pendingHazard && (
              <FlagHazardPanel
                onCancel={() => setPendingHazard(null)}
                onSave={async (values) => {
                  await createHazard({ uid, name: myName }, { ...pendingHazard, ...values });
                  toast.success("Danger spot pinned. Other runners will see it.");
                  setPendingHazard(null);
                  setMode("browse");
                }}
              />
            )}
          </AnimatePresence>
            {mode === "flag" && !pendingHazard && (
              <div className="bg-surface-container-high/95 backdrop-blur-xl rounded-2xl p-4 shadow-2xl border border-error/30 text-sm">
                <span className="font-bold text-error">Tap the map</span> where the danger is — a dark stretch,
                a risky crossing, a spot where runners get harassed.
              </div>
            )}
            {mode !== "browse" ? null : selectedTrail ? (
              <TrailCard
                trail={selectedTrail}
                uid={uid}
                onClose={() => setSelection(null)}
              />
            ) : selectedHazard ? (
              <HazardCard
                hazard={selectedHazard}
                uid={uid}
                onClose={() => setSelection(null)}
              />
            ) : (
              <div className="bg-surface-container-low/95 backdrop-blur-2xl rounded-3xl border border-outline-variant/10 shadow-[0_-20px_50px_rgba(0,0,0,0.5)]">
                <button
                  type="button"
                  onClick={() => setSheetOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-6 py-4"
                >
                  <div className="text-left">
                    <p className="text-[10px] font-black tracking-[0.3em] text-primary-container uppercase">
                      {me ? "Near you" : "In view"}
                    </p>
                    <h2 className="text-xl font-headline font-black tracking-tight italic uppercase">
                      {safeOnly ? "Safe trails" : "Jogging trails"}
                    </h2>
                  </div>
                  {sheetOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronUp className="w-5 h-5" />}
                </button>
                {sheetOpen && (
                  <div className="px-4 pb-4 max-h-[40vh] overflow-y-auto space-y-2">
                    {nearby.length === 0 ? (
                      <p className="px-2 pb-2 text-sm text-on-surface-variant">
                        No trails yet. Tap <span className="text-primary font-bold">Create trail</span> and
                        plot the route you run — mark it safe to suggest it to others.
                      </p>
                    ) : (
                      nearby.map(({ trail, away }) => {
                        const isSafe = trail.safe || trail.safeVoterIds.length > 0;
                        return (
                          <button
                            key={trail.id}
                            type="button"
                            onClick={() => {
                              setSelection({ kind: "trail", id: trail.id });
                              setFlyTarget({ bounds: boundsOf(trail.points), key: Date.now() });
                            }}
                            className="w-full flex items-center gap-4 bg-surface-container p-4 rounded-2xl text-left hover:bg-surface-container-high transition-colors"
                          >
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                isSafe ? "bg-primary-container/20 text-primary-container" : "bg-surface-container-highest text-on-surface-variant"
                              }`}
                            >
                              {isSafe ? <ShieldCheck className="w-5 h-5" /> : <Route className="w-5 h-5" />}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-headline font-black uppercase italic truncate">{trail.name}</p>
                              <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant">
                                {formatDistance(trail.distanceMeters)} · {away < 100 ? "right here" : `${formatDistance(away)} away`}
                              </p>
                            </div>
                            {trail.safeVoterIds.length > 0 && (
                              <span className="font-label text-[10px] font-bold text-primary-container">
                                {trail.safeVoterIds.length} ✓
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

// ─── Panels ──────────────────────────────────────────────────────────────────

const panelClass =
  "pointer-events-auto bg-surface-container-high/95 backdrop-blur-xl rounded-2xl p-5 shadow-2xl border";
const fieldClass =
  "w-full bg-surface-container rounded-xl px-4 py-3 text-sm text-on-surface placeholder:text-on-surface-variant/60 border border-outline-variant/10 focus:outline-none focus:ring-2 focus:ring-primary-container";

function SaveTrailPanel({
  points,
  onCancel,
  onSave,
}: {
  points: LatLng[];
  onCancel: () => void;
  onSave: (v: { name: string; notes: string; safe: boolean }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [safe, setSafe] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = validateTrail({ name, notes, points, safe });
    if (problem) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      await onSave({ name, notes, safe });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the trail.");
      setSaving(false);
    }
  };

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={`${panelClass} border-primary-container/20 space-y-3`}
    >
      <div className="flex justify-between items-center">
        <p className="font-headline font-black text-xs uppercase tracking-widest text-primary">
          Save trail · {formatDistance(pathLengthMeters(points))}
        </p>
        <button type="button" onClick={onCancel} aria-label="Back to drawing" className="text-on-surface-variant">
          <X className="w-4 h-4" />
        </button>
      </div>
      <input
        value={name}
        maxLength={TRAIL_NAME_MAX}
        onChange={(e) => setName(e.target.value)}
        placeholder="Trail name, e.g. Riverside 5K"
        aria-label="Trail name"
        className={fieldClass}
        autoFocus
      />
      <textarea
        value={notes}
        maxLength={NOTE_MAX}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional): surface, lighting, best time to run…"
        aria-label="Notes"
        rows={2}
        className={`${fieldClass} resize-none`}
      />
      <label className="flex items-center gap-3 cursor-pointer select-none">
        <input
          type="checkbox"
          checked={safe}
          onChange={(e) => setSafe(e.target.checked)}
          className="w-5 h-5 accent-[#cafd00]"
        />
        <span className="text-sm">
          <span className="font-bold">Suggest as a safe trail</span>
          <span className="block text-xs text-on-surface-variant">
            Well lit, busy enough, no known danger spots.
          </span>
        </span>
      </label>
      {error && <p className="text-sm text-error">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="w-full h-11 rounded-xl bg-kinetic-gradient text-on-primary-fixed font-headline font-black text-xs uppercase tracking-widest disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        Publish trail
      </button>
    </motion.form>
  );
}

function FlagHazardPanel({
  onCancel,
  onSave,
}: {
  onCancel: () => void;
  onSave: (v: { category: HazardCategory; note: string }) => Promise<void>;
}) {
  const [category, setCategory] = useState<HazardCategory | null>(null);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category) return setError("Pick what the danger is.");
    setSaving(true);
    setError(null);
    try {
      await onSave({ category, note });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't pin the danger spot.");
      setSaving(false);
    }
  };

  return (
    <motion.form
      onSubmit={submit}
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      className={`${panelClass} border-error/30 space-y-3`}
    >
      <div className="flex justify-between items-center">
        <p className="font-headline font-black text-xs uppercase tracking-widest text-error">
          What's dangerous here?
        </p>
        <button type="button" onClick={onCancel} aria-label="Cancel" className="text-on-surface-variant">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(HAZARD_CATEGORIES) as HazardCategory[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            aria-pressed={category === c}
            className={`px-3 py-2 rounded-full text-xs font-bold border transition-colors ${
              category === c
                ? "bg-error text-on-error border-transparent"
                : "bg-surface-container border-outline-variant/20 text-on-surface-variant"
            }`}
          >
            {HAZARD_CATEGORIES[c]}
          </button>
        ))}
      </div>
      <input
        value={note}
        maxLength={HAZARD_NOTE_MAX}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Details (optional), e.g. no streetlights after 7pm"
        aria-label="Details"
        className={`${fieldClass} focus:ring-error`}
      />
      {error && <p className="text-sm text-error">{error}</p>}
      <button
        type="submit"
        disabled={saving}
        className="w-full h-11 rounded-xl bg-error text-on-error font-headline font-black text-xs uppercase tracking-widest disabled:opacity-60 inline-flex items-center justify-center gap-2"
      >
        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
        Pin danger spot
      </button>
    </motion.form>
  );
}

function TrailCard({ trail, uid, onClose }: { trail: Trail; uid: string; onClose: () => void }) {
  const vouched = trail.safeVoterIds.includes(uid);
  const mine = trail.createdBy === uid;
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error(fail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-surface-container-low/95 backdrop-blur-2xl rounded-3xl p-6 border border-outline-variant/10 shadow-[0_-20px_50px_rgba(0,0,0,0.5)] space-y-4">
      <div className="flex justify-between items-start gap-4">
        <div className="min-w-0">
          {trail.safe && (
            <span className="inline-flex items-center gap-1 mb-2 px-2 py-0.5 rounded-full bg-primary-container/20 text-primary-container text-[10px] font-black uppercase tracking-widest">
              <ShieldCheck className="w-3 h-3" /> Suggested safe
            </span>
          )}
          <h2 className="font-headline font-black text-2xl uppercase italic leading-tight break-words">{trail.name}</h2>
          <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
            {formatDistance(trail.distanceMeters)} · by {mine ? "you" : trail.creatorName} · {timeAgo(trail.createdAt)}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="text-on-surface-variant shrink-0">
          <X className="w-5 h-5" />
        </button>
      </div>
      {trail.notes && <p className="text-sm text-on-surface-variant">{trail.notes}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => setTrailVouch(trail.id, uid, !vouched), "Couldn't save your vote.")}
          className={`flex-1 h-11 rounded-xl font-headline font-black text-xs uppercase tracking-widest inline-flex items-center justify-center gap-2 disabled:opacity-60 ${
            vouched ? "bg-primary-container text-on-primary-container" : "bg-surface-container-highest text-on-surface"
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          {vouched ? "You vouched safe" : "Vouch it's safe"}
          {trail.safeVoterIds.length > 0 && ` · ${trail.safeVoterIds.length}`}
        </button>
        {mine && (
          <button
            type="button"
            disabled={busy}
            aria-label="Delete trail"
            onClick={() => {
              if (!window.confirm("Delete this trail for everyone?")) return;
              void run(async () => {
                await deleteTrail(trail.id);
                onClose();
              }, "Couldn't delete the trail.");
            }}
            className="w-11 h-11 rounded-xl border border-error/40 text-error inline-flex items-center justify-center disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}

function HazardCard({ hazard, uid, onClose }: { hazard: Hazard; uid: string; onClose: () => void }) {
  const confirmed = hazard.confirmIds.includes(uid);
  const mine = hazard.createdBy === uid;
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>, fail: string) => {
    setBusy(true);
    try {
      await fn();
    } catch {
      toast.error(fail);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-surface-container-low/95 backdrop-blur-2xl rounded-3xl p-6 border border-error/20 shadow-[0_-20px_50px_rgba(0,0,0,0.5)] space-y-4">
      <div className="flex justify-between items-start gap-4">
        <div className="flex gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-error/15 text-error flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h2 className="font-headline font-black text-xl uppercase italic leading-tight">
              {HAZARD_CATEGORIES[hazard.category]}
            </h2>
            <p className="font-label text-[10px] uppercase tracking-widest text-on-surface-variant mt-1">
              Pinned by {mine ? "you" : hazard.creatorName} · {timeAgo(hazard.createdAt)}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="text-on-surface-variant shrink-0">
          <X className="w-5 h-5" />
        </button>
      </div>
      {hazard.note && <p className="text-sm text-on-surface-variant">{hazard.note}</p>}
      <div className="flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => setHazardConfirm(hazard.id, uid, !confirmed), "Couldn't save that.")}
          className={`flex-1 h-11 rounded-xl font-headline font-black text-xs uppercase tracking-widest disabled:opacity-60 ${
            confirmed ? "bg-error text-on-error" : "bg-surface-container-highest text-on-surface"
          }`}
        >
          {confirmed ? "You confirmed" : "Still there"}
          {hazard.confirmIds.length > 0 && ` · ${hazard.confirmIds.length}`}
        </button>
        {mine && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await deleteHazard(hazard.id);
                onClose();
              }, "Couldn't remove the pin.")
            }
            className="px-4 h-11 rounded-xl border border-outline-variant/30 text-on-surface-variant font-label text-[10px] font-bold uppercase tracking-widest disabled:opacity-60"
          >
            It's gone
          </button>
        )}
      </div>
    </div>
  );
}
