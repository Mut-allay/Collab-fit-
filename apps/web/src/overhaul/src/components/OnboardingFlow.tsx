import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOnboardingStore } from "@/store/onboardingStore";
import { useAuth } from "@/contexts/AuthContext";
import { connectGoogleFit } from "@/overhaul/lib/googleFit";
import BrandMark from "./BrandMark";
import ThemeToggle from "./ThemeToggle";
import OnboardingStep1 from "./OnboardingStep1";
import OnboardingStep2 from "./OnboardingStep2";
import OnboardingStep3 from "./OnboardingStep3";
import OnboardingStep4 from "./OnboardingStep4";
import OnboardingSuccess from "./OnboardingSuccess";
import type { OnboardingMetrics } from "@/overhaul/src/types";
import { toast } from "sonner";
import { markOnboardingCompleteLocally, onboardingToProfile } from "@/lib/onboarding";
import { formatJoinCode, joinTeamWithCode, normalizeJoinCode } from "@/lib/teamCodeService";

export default function OnboardingFlow() {
  const { step, metrics, updateMetrics, setStep, reset } = useOnboardingStore();
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { currentUser, userProfile, updateUserProfile } = useAuth();

  // Each step starts at the top, not where the previous one was scrolled to.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const handleUpdateMetrics = (data: Partial<OnboardingMetrics>) =>
    updateMetrics(data);

  const handleContinue = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setIsLoading(true);
    await new Promise((r) => setTimeout(r, 400));
    setIsLoading(false);
    if (step < 4) setStep(step + 1);
  };

  const handleComplete = async (e: React.FormEvent) => {
    e?.preventDefault();
    setIsLoading(true);
    try {
      // Saves the answers and marks onboarding done on the profile, so
      // signing in on another device skips onboarding.
      await updateUserProfile(onboardingToProfile(metrics));
    } catch (err) {
      console.error("Could not save onboarding answers:", err);
      toast.error("Couldn't save your answers. Check your connection and try again.");
      return;
    } finally {
      setIsLoading(false);
    }
    markOnboardingCompleteLocally();
    setStep(5);
    void redeemJoinCode(metrics.joinCode);
  };

  // Joins the team for a code typed in step 2. If it fails, the code stays on
  // the profile and is prefilled on the Teams page.
  const redeemJoinCode = async (raw: string | undefined) => {
    const code = raw ? normalizeJoinCode(raw) : null;
    if (!currentUser || !code) return;
    try {
      const { teamName } = await joinTeamWithCode(await currentUser.getIdToken(), code);
      toast.success(`You've joined ${teamName}!`);
    } catch (err) {
      const reason = err instanceof Error ? err.message : "Something went wrong.";
      toast.error(`Couldn't join with code ${formatJoinCode(code)}: ${reason} You can try again on the Teams page.`);
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    } else {
      navigate("/");
    }
  };

  const commonProps = {
    metrics,
    onUpdateMetrics: handleUpdateMetrics,
    onBack: handleBack,
    onContinue: handleContinue,
    onComplete: handleComplete,
    onConnectGoogleFit: () => connectGoogleFit(currentUser?.uid ?? ""),
    isLoading,
  };

  return (
    <div className="min-h-screen bg-background pb-12 overflow-x-hidden text-on-surface">
      <header className="mx-auto flex h-20 max-w-xl items-center justify-between px-5">
        <BrandMark />
        <ThemeToggle />
      </header>
      <div className="mx-auto max-w-xl px-5">
        {step <= 4 ? (
          <div className="mb-7 flex items-center gap-4">
            <div className="flex flex-1 gap-1.5" aria-hidden>
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= step ? "bg-steps" : "bg-surface-container-highest"}`} />
              ))}
            </div>
            <p className="text-[13px] text-on-surface-variant">{step} of 4</p>
          </div>
        ) : null}
        {step === 1 && <OnboardingStep1 {...commonProps} />}
        {step === 2 && <OnboardingStep2 {...commonProps} />}
        {step === 3 && <OnboardingStep3 {...commonProps} />}
        {step === 4 && <OnboardingStep4 {...commonProps} />}
        {step === 5 && (
          <OnboardingSuccess
            metrics={metrics}
            name={userProfile?.displayName ?? currentUser?.displayName}
            onComplete={() => {
              reset();
              navigate("/dashboard");
            }}
          />
        )}
      </div>
    </div>
  );
}
