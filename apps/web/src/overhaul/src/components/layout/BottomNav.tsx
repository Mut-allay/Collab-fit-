import { NavLink, useLocation } from "react-router-dom";
import { Briefcase, House, MapPin, Trophy, Zap } from "lucide-react";

const TABS = [
  { to: "/dashboard", label: "Home", icon: House, also: ["/steps", "/profile"] },
  { to: "/challenges", label: "Battles", icon: Zap, also: ["/teams"] },
  { to: "/map", label: "Map", icon: MapPin, also: [] },
  { to: "/corporate", label: "Corporate", icon: Briefcase, also: [] },
  { to: "/leaderboard", label: "Ranks", icon: Trophy, also: [] },
];

const slide = "transition-transform duration-[420ms] ease-[cubic-bezier(.3,1.25,.5,1)]";

/**
 * Bar with a notch that slides under the open tab's raised button. The Expo app
 * hides this one (nav.fixed.bottom-0) and draws its own: mobile/src/TabBar.tsx.
 */
export default function BottomNav() {
  const { pathname } = useLocation();
  const active = Math.max(
    0,
    TABS.findIndex((t) => [t.to, ...t.also].some((p) => pathname === p || pathname.startsWith(`${p}/`)))
  );
  return (
    <nav
      aria-label="Main"
      className="fixed bottom-0 inset-x-0 z-50 mx-auto h-[92px] max-w-[480px] [overflow-x:clip] drop-shadow-[0_-6px_16px_rgba(0,0,0,0.16)]"
    >
      {/* Three bars wide with the notch in the middle, so it can slide either way. */}
      <div
        className={`absolute inset-y-0 -left-full w-[300%] ${slide}`}
        style={{ transform: `translateX(${(active - 2) * 6.6667}%)` }}
        aria-hidden
      >
        <svg viewBox="0 0 800 92" preserveAspectRatio="none" className="h-full w-full">
          <path d="M0 14H358C370 14 371 49 400 49S430 14 442 14H800V92H0Z" fill="rgb(var(--nav))" />
        </svg>
      </div>
      <div
        className={`absolute inset-x-0 -top-3.5 ${slide}`}
        style={{ transform: `translateX(${active * 20}%)` }}
        aria-hidden
      >
        <span className="absolute left-[10%] h-[54px] w-[54px] -translate-x-1/2 rounded-full bg-primary-container" />
      </div>
      <div className="absolute inset-0 grid grid-cols-5">
        {TABS.map(({ to, label, icon: Icon }, i) => (
          <NavLink
            key={to}
            to={to}
            className={`flex flex-col items-center gap-1 pt-7 text-[12px] font-bold ${
              i === active ? "text-on-surface" : "text-on-surface-variant"
            }`}
          >
            <Icon
              className={`h-6 w-6 ${slide} ${i === active ? "-translate-y-[27px] text-[#182000]" : ""}`}
              aria-hidden
            />
            {label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
