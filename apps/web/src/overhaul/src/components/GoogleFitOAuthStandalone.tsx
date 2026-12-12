import { useEffect } from "react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { connectErrorMessage } from "@/lib/googleFitService";

/** For overhaul App (no Router): handle `?googleFit=` after OAuth redirect, then strip it from URL. */
export function GoogleFitOAuthStandalone() {
  const { updateUserProfile } = useAuth();

  useEffect(() => {
    const googleFit = new URLSearchParams(window.location.search).get(
      "googleFit"
    );
    if (!googleFit) return;

    if (googleFit === "connected") {
      toast.success(
        "Google Health connected! Your activity will sync automatically."
      );
      void updateUserProfile({ googleFitConnected: true });
    } else if (googleFit === "error") {
      toast.error(
        connectErrorMessage(
          new URLSearchParams(window.location.search).get("reason")
        )
      );
    }

    const p = new URLSearchParams(window.location.search);
    p.delete("googleFit");
    p.delete("reason");
    const qs = p.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
