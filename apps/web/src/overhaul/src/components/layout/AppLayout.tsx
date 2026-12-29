import { Outlet } from "react-router-dom";
import { RunPill } from "@/overhaul/src/routes/RunPage";
import BottomNav from "./BottomNav";

export default function AppLayout() {
  return (
    <div className="min-h-screen bg-background text-on-surface">
      <Outlet />
      <RunPill />
      <BottomNav />
    </div>
  );
}
