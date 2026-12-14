import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { usePlanSelection } from "@/hooks/usePlanSelection";
import { LoadingSpinner } from "@/components/ui/LoadingSpinner";
import { Button } from "@/components/ui/button";
import { PlanFilters } from "@/components/plans/PlanFilters";
import { PlanGrid } from "@/components/plans/PlanGrid";

export default function PlanSelectionPage() {
  const navigate = useNavigate();
  const {
    loading,
    error,
    allPlans,
    filteredPlans,
    selectedCategory,
    setSelectedCategory,
    selectedDifficulty,
    setSelectedDifficulty,
    selectingPlanId,
    handleSelectPlan,
    currentPlanId,
  } = usePlanSelection();

  if (loading) {
    return <LoadingSpinner message="Loading workout plans..." />;
  }

  if (error) {
    return <div className="text-center text-error p-8">Error: {error}</div>;
  }

  return (
    <div className="overhaul dark min-h-screen bg-background text-on-surface relative">

      <div className="relative z-10 container mx-auto p-6 max-w-6xl">
      <motion.div
        className="text-center mb-8"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <h1 className="text-4xl font-bold mb-4 font-headline font-black uppercase tracking-tight text-on-surface">Choose Your Workout Plan 🏋️‍♂️</h1>
        <p className="text-xl text-on-surface-variant max-w-2xl mx-auto font-body">
          Select a plan that matches your fitness goals and experience level.
        </p>
      </motion.div>

      {currentPlanId && (
        <motion.div
          className="mb-6 p-4 bg-surface-container-low backdrop-blur-sm border border-outline-variant/20 rounded-lg text-center"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
        >
            <p className="text-primary font-medium font-body">
              ✅ You currently have a plan selected. Choose a new one to switch.
            </p>
        </motion.div>
      )}

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.2 }}
      >
        <PlanFilters
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          selectedDifficulty={selectedDifficulty}
          setSelectedDifficulty={setSelectedDifficulty}
        />
        <div className="text-sm text-on-surface-variant mb-6 font-body">
          Showing {filteredPlans.length} of {allPlans.length} plans
        </div>
      </motion.div>

      <PlanGrid
        plans={filteredPlans}
        currentPlanId={currentPlanId}
        selectingPlanId={selectingPlanId}
        onSelectPlan={handleSelectPlan}
      />

      <div className="mt-8 text-center">
        <Button variant="outline" onClick={() => navigate("/dashboard")}>
          Back to Dashboard
        </Button>
      </div>
      </div>
    </div>
  );
}
