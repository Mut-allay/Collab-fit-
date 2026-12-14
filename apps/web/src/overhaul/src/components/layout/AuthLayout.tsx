import { Outlet } from "react-router-dom";

/**
 * Full-bleed dark shell for the public pages. Each page draws its own header,
 * so this only sets the theme and background.
 */
export default function AuthLayout() {
  return (
    <div className="overhaul dark min-h-screen bg-background text-on-surface selection:bg-primary selection:text-on-primary">
      <Outlet />
    </div>
  );
}
