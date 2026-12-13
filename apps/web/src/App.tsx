import { createBrowserRouter, RouterProvider, Navigate, useNavigate } from "react-router-dom";
import { lazy, Suspense, type ComponentType } from "react";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "sonner";

// Layouts
import AuthLayout from "@/overhaul/src/components/layout/AuthLayout";
import AppLayout from "@/overhaul/src/components/layout/AppLayout";
import ProtectedRoute from "@/overhaul/src/components/layout/ProtectedRoute";

import { SHOW_DEMO_SCREENS } from "@/lib/features";
import { createOverhaulNavigate } from "@/lib/overhaulNavigate";

// Pages are loaded on demand so the first visit only downloads what it needs.
function page(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(load);
  return (
    <Suspense fallback={<PageFallback />}>
      <Page />
    </Suspense>
  );
}

function PageFallback() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

// Demo screens take an onNavigate prop; bridge it to the router.
type NavProps = { onNavigate: ReturnType<typeof createOverhaulNavigate> };
function withNav(load: () => Promise<{ default: ComponentType<NavProps> }>) {
  const Screen = lazy(load);
  function Wrapped() {
    const nav = createOverhaulNavigate(useNavigate());
    return <Screen onNavigate={nav} />;
  }
  return page(() => Promise.resolve({ default: Wrapped }));
}

// Placeholder-data screens, only routed when SHOW_DEMO_SCREENS is on.
const demoRoutes = SHOW_DEMO_SCREENS
  ? [
      { path: "/social", element: withNav(() => import("@/overhaul/src/components/SocialFeed")) },
      { path: "/map", element: withNav(() => import("@/overhaul/src/components/RunClubMap")) },
      { path: "/workouts", element: withNav(() => import("@/overhaul/src/components/Workouts")) },
      { path: "/corporate", element: page(() => import("@/overhaul/src/components/CorporateHub")) },
      { path: "/challenges", element: page(() => import("@/overhaul/src/components/TeamChallenges")) },
      { path: "/active-workout", element: withNav(() => import("@/overhaul/src/components/ActiveWorkout")) },
    ]
  : [];

const router = createBrowserRouter([
  // ─── Public / Auth (AuthLayout header) ──────────────────────────────────────
  {
    element: <AuthLayout />,
    children: [
      { path: "/", element: page(() => import("@/overhaul/src/routes/landingRoute")) },
      { path: "/auth", element: page(() => import("@/overhaul/src/routes/landingRoute")) },
      { path: "/login", element: page(() => import("@/overhaul/src/routes/loginRoute")) },
      { path: "/signup", element: page(() => import("@/overhaul/src/routes/signupRoute")) },
      { path: "/verify", element: page(() => import("@/overhaul/src/routes/DataVerificationRoute")) },
    ],
  },

  // ─── Onboarding (auth required, no onboarding guard) ────────────────────────
  {
    element: <ProtectedRoute onboardingGuard={false} />,
    children: [{ path: "/onboarding", element: page(() => import("@/overhaul/src/components/OnboardingFlow")) }],
  },

  // ─── Authenticated app (AppLayout with top header + bottom nav) ──────────────
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: "/dashboard", element: page(() => import("@/overhaul/src/routes/dashboardRoute")) },
          { path: "/leaderboard", element: page(() => import("@/overhaul/src/routes/leaderboardRoute")) },
          { path: "/profile", element: page(() => import("@/overhaul/src/routes/profileRoute")) },
          ...demoRoutes,
          { path: "/progress", element: page(() => import("@/overhaul/src/routes/ProgressPage")) },
          { path: "/plans", element: page(() => import("@/overhaul/src/routes/PlanSelectionPage")) },
          { path: "/plans/:planId", element: page(() => import("@/overhaul/src/routes/ViewPlanPage")) },
          { path: "/workout-history", element: page(() => import("@/overhaul/src/routes/WorkoutHistoryPage")) },
          { path: "/teams", element: page(() => import("@/overhaul/src/routes/TeamsPage")) },
          { path: "/teams/create", element: page(() => import("@/overhaul/src/routes/CreateTeamPage")) },
          { path: "/teams/invitations", element: page(() => import("@/overhaul/src/routes/InvitationsPage")) },
          { path: "/verification", element: page(() => import("@/overhaul/src/routes/DataVerificationRoute")) },
        ],
      },
    ],
  },

  // ─── Fullscreen standalone (no nav shell) ───────────────────────────────────
  { path: "/workout/:planId/:phaseId", element: page(() => import("@/overhaul/src/routes/WorkoutSessionPage")) },
  { path: "/workout-summary/:planId/:phaseId", element: page(() => import("@/overhaul/src/routes/WorkoutSummaryPage")) },

  // ─── Catch-all ───────────────────────────────────────────────────────────────
  { path: "*", element: <Navigate to="/" replace /> },
]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "#0f0f0f",
            color: "#ffffff",
            border: "1px solid rgba(202,253,0,0.25)",
            borderRadius: "16px",
            fontFamily: "Manrope, sans-serif",
          },
        }}
      />
    </AuthProvider>
  );
}