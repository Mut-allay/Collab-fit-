import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import AuthLanding from "@/overhaul/src/components/AuthLanding";
import { useAuth } from "@/contexts/AuthContext";
import { createOverhaulNavigate } from "@/lib/overhaulNavigate";
import { postLoginPath } from "@/lib/onboarding";

export default function LandingRoute() {
  const { currentUser, userProfile, loading } = useAuth();
  const navigate = useNavigate();
  const onNav = createOverhaulNavigate(navigate);

  useEffect(() => {
    if (!loading && currentUser) {
      navigate(postLoginPath(userProfile), { replace: true });
    }
  }, [currentUser, userProfile, loading, navigate]);

  if (loading || currentUser) {
    return null;
  }

  return (
    <div className="overhaul dark min-h-screen">
      <AuthLanding
        onNavigate={onNav}
        onSuccess={() => navigate(postLoginPath(userProfile))}
      />
    </div>
  );
}
