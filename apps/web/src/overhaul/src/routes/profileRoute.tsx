import { useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import ProfileView from "@/components/overhaul/ProfileView";
import ProfileDetailsCard from "@/components/overhaul/ProfileDetailsCard";
import { useAuth } from "@/contexts/AuthContext";
import TopBar from "@/overhaul/src/components/TopBar";

export default function ProfileRoute() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background pb-32 text-on-surface">
      <TopBar title="Profile" back="/dashboard" />
      <main className="mx-auto max-w-xl space-y-3.5 px-5">
        <ProfileView />
        <ProfileDetailsCard />
        <button
          type="button"
          onClick={() => void logout().then(() => navigate("/", { replace: true }))}
          className="btn btn-soft w-full"
        >
          <LogOut className="h-5 w-5" aria-hidden />
          Log out
        </button>
      </main>
    </div>
  );
}
