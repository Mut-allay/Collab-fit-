import { motion } from "framer-motion";
import { OnboardingProps } from "@/overhaul/src/types";

export default function OnboardingStep2({
  metrics,
  onUpdateMetrics,
  onBack,
  onContinue,
  isLoading,
}: OnboardingProps) {

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-6"
    >
      <div>
        <h2 className="mb-2 font-headline text-[42px]">
          Tell us about your fitness journey.
        </h2>
        <p className="text-on-surface-variant text-lg max-w-md">
          Precision starts with the right data. Help us tailor your profile.
        </p>
      </div>

      {/* Onboarding Form */}
      <form onSubmit={onContinue} className="space-y-6">
        {/* Bio-Metrics Bento Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-container-low p-6 rounded-xl border-none">
            <label className="block font-label text-[13px] text-on-surface-variant mb-4">
              Height (cm)
            </label>
            <input
              type="number"
              placeholder="185"
              value={metrics.height}
              onChange={(e) => onUpdateMetrics({ height: e.target.value })}
              className="w-full bg-transparent border-none text-5xl font-headline font-bold text-on-surface focus:ring-0 p-0 placeholder:text-surface-container-highest"
            />
          </div>
          <div className="bg-surface-container-low p-6 rounded-xl border-none">
            <label className="block font-label text-[13px] text-on-surface-variant mb-4">
              Weight (kg)
            </label>
            <input
              type="number"
              placeholder="82"
              value={metrics.weight}
              onChange={(e) => onUpdateMetrics({ weight: e.target.value })}
              className="w-full bg-transparent border-none text-5xl font-headline font-bold text-on-surface focus:ring-0 p-0 placeholder:text-surface-container-highest"
            />
          </div>
        </div>

        {/* Join Code Section (Added from images) */}
        <div>
          <h3 className="font-headline font-bold text-2xl mb-6 flex items-center gap-2">
            <span className="w-2 h-2 bg-primary rounded-full"></span>
            Join a Team or Corporation
          </h3>
          <div className="bg-surface-container-low p-8 rounded-xl space-y-4">
            <p className="text-on-surface-variant text-sm max-w-sm">
              Have a code from your team or company? Enter it here to sync with your colleagues and start competing.
            </p>
            <div>
              <label className="block font-label text-[13px] text-on-surface-variant mb-2">
                Enter Join Code
              </label>
              <input
                type="text"
                placeholder="e.g., ABC-234"
                value={metrics.joinCode || ""}
                onChange={(e) => onUpdateMetrics({ joinCode: e.target.value })}
                className="w-full bg-surface-container p-4 rounded-xl border border-outline-variant/10 focus:ring-1 focus:ring-primary-dim outline-none transition-all"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-2.5 pt-2">
          <button type="button" onClick={onBack} className="btn btn-soft flex-1">
            Back
          </button>
          <button type="submit" disabled={isLoading} className="btn flex-[2]">
            {isLoading ? "Saving…" : "Next"}
          </button>
        </div>
      </form>

    </motion.div>
  );
}
