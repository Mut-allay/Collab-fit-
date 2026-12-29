import { motion } from "framer-motion";
import Photo, { type PhotoName } from "./Photo";
import type { FitnessGoal, FitnessLevel, OnboardingProps } from "@/overhaul/src/types";

const GOALS: { id: FitnessGoal; label: string; photo: PhotoName; at: string }[] = [
  { id: "social-competition", label: "Beating my friends", photo: "lineup", at: "50% 40%" },
  { id: "general-fitness", label: "Walking every day", photo: "road", at: "60% 50%" },
  { id: "lose-weight", label: "Losing weight", photo: "legs", at: "20% 50%" },
];

const activityLevels: {
  id: FitnessLevel;
  label: string;
  desc: string;
}[] = [
  { id: "beginner", label: "Beginner", desc: "New to running or getting back" },
  { id: "intermediate", label: "Intermediate", desc: "Regular runner (3-5x/week)" },
  { id: "advanced", label: "Advanced", desc: "Experienced, training for races" },
];

export default function OnboardingStep3({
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
      className="space-y-6"
    >
      <div>
        <h2 className="mb-2 font-headline text-[42px]">
          What gets you moving?
        </h2>
      </div>

      <form onSubmit={onContinue} className="space-y-6">
        <div className="grid gap-3">
          {GOALS.map(({ id, label, photo, at }) => (
            <button
              key={id}
              type="button"
              aria-pressed={metrics.goal === id}
              onClick={() => onUpdateMetrics({ goal: id })}
              className={`relative h-32 overflow-hidden rounded-[24px] border-[3px] text-left text-white ${
                metrics.goal === id ? "border-steps" : "border-transparent"
              }`}
            >
              <Photo name={photo} at={at} className="shade" />
              <span className="absolute bottom-3 left-4 z-10 text-lg font-extrabold">{label}</span>
            </button>
          ))}
        </div>

        {/* Activity Level */}
        <div>
          <h3 className="font-headline font-bold text-2xl mb-6">Experience Level</h3>
          <div className="space-y-3">
            {activityLevels.map((level) => (
              <label
                key={level.id}
                className="flex items-center gap-4 p-5 rounded-2xl bg-surface-container cursor-pointer hover:bg-surface-container-high transition-colors"
              >
                <input
                  type="radio"
                  name="level"
                  checked={metrics.fitnessLevel === level.id}
                  onChange={() => onUpdateMetrics({ fitnessLevel: level.id })}
                  className="w-5 h-5 accent-primary"
                />
                <div>
                  <div className="font-semibold">{level.label}</div>
                  <div className="text-sm text-on-surface-variant">{level.desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Weekly Target */}
        <div>
          <label className="block font-label text-sm mb-3">Weekly Running Goal</label>
          <input
            type="range"
            min="5"
            max="100"
            step="5"
            value={metrics.weeklyGoal || 20}
            onChange={(e) => onUpdateMetrics({ weeklyGoal: parseInt(e.target.value, 10) })}
            className="w-full accent-primary"
          />
          <div className="flex justify-between text-sm mt-1">
            <span>5 km</span>
            <span className="font-semibold text-primary">{metrics.weeklyGoal || 20} km</span>
            <span>100 km</span>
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
