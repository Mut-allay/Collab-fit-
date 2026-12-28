import type { NavigateFunction } from "react-router-dom";
import type { ScreenState } from "@/overhaul/src/types";

const ROUTES: Partial<Record<ScreenState, string>> = {
  landing: "/",
  login: "/login",
  signup: "/signup",
  dashboard: "/dashboard",
  steps: "/steps",
  leaderboard: "/leaderboard",
  map: "/map",
  social: "/social",
  corporate: "/corporate",
  challenges: "/challenges",
  teams: "/teams",
  profile: "/profile",
  onboarding: "/onboarding",
};

export function createOverhaulNavigate(navigate: NavigateFunction) {
  return (screen: ScreenState) => {
    const to = ROUTES[screen];
    if (to) navigate(to);
    else navigate("/dashboard");
  };
}
