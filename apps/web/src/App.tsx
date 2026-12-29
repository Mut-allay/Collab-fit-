import { createBrowserRouter, RouterProvider, Navigate, useNavigate, type RouteObject } from "react-router-dom";
import { lazy, Suspense, type ComponentType } from "react";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "sonner";

// Layouts
import AuthLayout from "@/overhaul/src/components/layout/AuthLayout";
import AppLayout from "@/overhaul/src/components/layout/AppLayout";
import ProtectedRoute from "@/overhaul/src/components/layout/ProtectedRoute";

import ErrorPage from "@/overhaul/src/routes/ErrorPage";
import { loadPage } from "@/lib/loadPage";
import { SHOW_DEMO_SCREENS } from "@/lib/features";
import { createOverhaulNavigate } from "@/lib/overhaulNavigate";

// Pages are loaded on demand so the first visit only downloads what it needs.
function page(load: () => Promise<{ default: ComponentType }>) {
  const Page = lazy(() => loadPage(load));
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
  const Screen = lazy(() => loadPage(load));
  function Wrapped() {
    const nav = createOverhaulNavigate(useNavigate());
    return <Screen onNavigate={nav} />;
  }
  return page(() => Promise.resolve({ default: Wrapped }));
}

// Placeholder-data screens, only routed when SHOW_DEMO_SCREENS is on.
const demoRoutes = SHOW_DEMO_SCREENS
  ? [{ path: "/social", element: withNav(() => import("@/overhaul/src/components/SocialFeed")) }]
  : [];

const routes: RouteObject[] = [
  // ─── Public / Auth (AuthLayout header) ──────────────────────────────────────
  {
    element: <AuthLayout />,
    children: [
      { path: "/", element: page(() => import("@/overhaul/src/routes/landingRoute")) },
      { path: "/auth", element: page(() => import("@/overhaul/src/routes/landingRoute")) },
      { path: "/login", element: page(() => import("@/overhaul/src/routes/loginRoute")) },
      { path: "/signup", element: page(() => import("@/overhaul/src/routes/signupRoute")) },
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
      // Full screen, without the bottom bar.
      { path: "/run", element: page(() => import("@/overhaul/src/routes/RunPage")) },
      { path: "/runs/:id", element: page(() => import("@/overhaul/src/routes/RunDetailPage")) },
      {
        element: <AppLayout />,
        children: [
          { path: "/dashboard", element: page(() => import("@/overhaul/src/routes/dashboardRoute")) },
          { path: "/steps", element: page(() => import("@/overhaul/src/routes/StepsPage")) },
          { path: "/leaderboard", element: page(() => import("@/overhaul/src/routes/RanksPage")) },
          { path: "/profile", element: page(() => import("@/overhaul/src/routes/profileRoute")) },
          { path: "/challenges", element: page(() => import("@/overhaul/src/routes/ChallengesPage")) },
          { path: "/map", element: page(() => import("@/overhaul/src/routes/MapPage")) },
          { path: "/corporate", element: page(() => import("@/overhaul/src/routes/CorporatePage")) },
          { path: "/teams", element: page(() => import("@/overhaul/src/routes/TeamsPage")) },
          { path: "/teams/create", element: page(() => import("@/overhaul/src/routes/CreateTeamPage")) },
          { path: "/teams/invitations", element: page(() => import("@/overhaul/src/routes/InvitationsPage")) },
          ...demoRoutes,
        ],
      },
    ],
  },

  // ─── Catch-all ───────────────────────────────────────────────────────────────
  { path: "*", element: <Navigate to="/" replace /> },
];

const router = createBrowserRouter([{ errorElement: <ErrorPage />, children: routes }]);

export default function App() {
  return (
    <AuthProvider>
      <RouterProvider router={router} />
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "rgb(var(--on-surface))",
            color: "rgb(var(--surface))",
            border: "none",
            borderRadius: "16px",
            fontFamily: "Manrope, sans-serif",
          },
        }}
      />
    </AuthProvider>
  );
}