import { Navigate, useNavigate } from "react-router-dom";
import SignUp from "@/overhaul/src/components/SignUp";
import { useAuth } from "@/contexts/AuthContext";
import { createOverhaulNavigate } from "@/lib/overhaulNavigate";
import { postLoginPath } from "@/lib/onboarding";

export default function SignupRoute() {
  const { currentUser, userProfile, loading } = useAuth();
  const navigate = useNavigate();
  const onNav = createOverhaulNavigate(navigate);

  if (loading) {
    return null;
  }

  if (currentUser) {
    return <Navigate to={postLoginPath(userProfile)} replace />;
  }

  return (
    <div className="overhaul dark min-h-screen">
      <SignUp
        onNavigate={onNav}
        onSuccess={() => navigate("/onboarding")}
      />
    </div>
  );
}
