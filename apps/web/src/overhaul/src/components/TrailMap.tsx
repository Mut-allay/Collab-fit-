import { useEffect, useRef, type ReactNode } from "react";
import { CircleMarker, MapContainer, Polyline, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import type { LatLng } from "@/lib/mapService";
import { segments } from "@/lib/runMath";
import { useTheme } from "@/lib/theme";

// CARTO needs a (free) key; without one it stamps "API KEY REQUIRED" on the map.
const CARTO_KEY = import.meta.env.VITE_CARTO_API_KEY as string | undefined;

/** Street map in the current light or dark look. */
export function MapTiles() {
  const style = useTheme() === "light" ? "light_all" : "dark_all";
  return (
    <TileLayer
      key={style}
      url={
        `https://{s}.basemaps.cartocdn.com/rastertiles/${style}/{z}/{x}/{y}{r}.png` +
        (CARTO_KEY ? `?key=${encodeURIComponent(CARTO_KEY)}` : "")
      }
      subdomains="abcd"
      maxZoom={19}
    />
  );
}

export function MapCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] text-on-surface-variant ${className}`}>
      Map ©{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
        OpenStreetMap
      </a>{" "}
      contributors ©{" "}
      <a href="https://carto.com/attributions" target="_blank" rel="noreferrer" className="underline">
        CARTO
      </a>
    </p>
  );
}

const pair = (p: LatLng): [number, number] => [p.lat, p.lng];

/** A run's path: a dark edge under lime, so it reads on both map styles. */
export function TrailLine({ points, live = false }: { points: (LatLng & { gap?: true })[]; live?: boolean }) {
  const first = points[0];
  const last = points[points.length - 1];
  const lines = segments(points).map((s) => s.map(pair));
  return (
    <>
      <Polyline interactive={false} positions={lines} pathOptions={{ color: "#101312", weight: 10, opacity: 0.85 }} />
      <Polyline interactive={false} positions={lines} pathOptions={{ color: "#cafd00", weight: 6 }} />
      {first ? (
        <CircleMarker
          interactive={false}
          center={pair(first)}
          radius={7}
          pathOptions={{ color: "#101312", weight: 3, fillColor: "#ffffff", fillOpacity: 1 }}
        />
      ) : null}
      {last ? (
        <CircleMarker
          interactive={false}
          center={pair(last)}
          radius={live ? 10 : 7}
          pathOptions={{ color: "#101312", weight: 3, fillColor: live ? "#4c8dff" : "#cafd00", fillOpacity: 1 }}
        />
      ) : null}
    </>
  );
}

/** Centres the map once, as soon as there's somewhere to centre on. */
export function CentreOnce({ at }: { at: LatLng | undefined }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (!at || done.current) return;
    done.current = true;
    map.setView([at.lat, at.lng], 16);
  }, [at, map]);
  return null;
}

function Follow({ at }: { at: LatLng | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (at) map.setView([at.lat, at.lng], Math.max(map.getZoom(), 16), { animate: true });
  }, [at, map]);
  return null;
}

type Props = {
  points: (LatLng & { gap?: true })[];
  /** Keep the newest point centred, instead of showing the whole trail. */
  live?: boolean;
  children?: ReactNode;
};

export default function TrailMap({ points, live = false, children }: Props) {
  const last = points[points.length - 1];
  const wholeTrail =
    !live && points.length > 1
      ? { bounds: points.map(pair), boundsOptions: { padding: [36, 36] as [number, number], maxZoom: 17 } }
      : { center: last ? pair(last) : ([20, 0] as [number, number]), zoom: last ? 16 : 2 };
  return (
    <MapContainer
      {...wholeTrail}
      zoomControl={false}
      attributionControl={false}
      className="h-full w-full"
      style={{ background: "rgb(var(--surface-container-highest))" }}
    >
      <MapTiles />
      {live ? <Follow at={last} /> : null}
      <TrailLine points={points} live={live} />
      {children}
    </MapContainer>
  );
}
