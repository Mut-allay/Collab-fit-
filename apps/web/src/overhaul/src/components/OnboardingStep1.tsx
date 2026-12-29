import { motion } from "framer-motion";
import BirthDateSelect from "@/components/BirthDateSelect";
import { fieldCls, fieldLabelCls } from "./AuthSheet";
import type { Gender, OnboardingProps } from "@/overhaul/src/types";

export default function OnboardingStep1({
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
          Complete your profile
        </h2>
        <p className="text-on-surface-variant text-lg">
          Just a few more details before you begin.
        </p>
      </div>

      <form onSubmit={onContinue} className="space-y-6">
        <div className="space-y-6">
          <div className="space-y-5">
            <div>
              <label htmlFor="gender" className={fieldLabelCls}>
                Gender
              </label>
              <select
                id="gender"
                value={metrics.gender || ""}
                onChange={(e) => onUpdateMetrics({ gender: e.target.value as Gender })}
                className={fieldCls}
                disabled={isLoading}
              >
                <option value="">Select</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="non-binary">Non-binary</option>
                <option value="prefer-not">Prefer not to say</option>
              </select>
            </div>
            <div>
              <p className="mb-2 text-sm font-bold">Date of birth</p>
              <BirthDateSelect
                value={metrics.dateOfBirth || ""}
                onChange={(dateOfBirth) => onUpdateMetrics({ dateOfBirth })}
                selectClassName={fieldCls}
                disabled={isLoading}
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
