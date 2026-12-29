import { useCallback, useState } from "react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import Dashboard from "@/overhaul/src/components/Dashboard";
import { useAuth } from "@/contexts/AuthContext";
import {
  summarizeDailyLogs,
  useDailyActivityLogsQuery,
} from "@/hooks/useDailyActivityLogsQuery";
import {
  initiateGoogleFitConnect,
  syncGoogleFitNow,
  SyncError,
} from "@/lib/googleFitService";

import { METRICS } from "@/lib/stepHistory";

const STEPS_GOAL = METRICS.steps.goal;
const CALORIES_GOAL = METRICS.calories.goal;
const DISTANCE_GOAL_METERS = METRICS.distance.goal;

export function DashboardShell() {
  const [isSyncingGoogleFit, setIsSyncingGoogleFit] = useState(false);
  const queryClient = useQueryClient();
  const { currentUser, userProfile, updateUserProfile } = useAuth();

  const { data: logs = [] } = useDailyActivityLogsQuery(currentUser?.uid);
  const summary = summarizeDailyLogs(logs, {
    stepsGoal: STEPS_GOAL,
    caloriesGoal: CALORIES_GOAL,
    distanceGoalMeters: DISTANCE_GOAL_METERS,
  });

  const handleConnectGoogleFit = useCallback(() => {
    if (!currentUser) return;
    initiateGoogleFitConnect(currentUser.uid);
  }, [currentUser]);

  const handleSyncGoogleFit = useCallback(async () => {
    if (!currentUser) return;
    setIsSyncingGoogleFit(true);
    try {
      const idToken = await currentUser.getIdToken();
      await syncGoogleFitNow(idToken);
      await updateUserProfile({});
      await queryClient.invalidateQueries({ queryKey: ["dailyActivityLogs"] });
      void queryClient.invalidateQueries({ queryKey: ["stepHistory"] });
      toast.success("Sync complete!");
    } catch (err) {
      if (err instanceof SyncError && err.reconnectRequired) {
        await updateUserProfile({}).catch(() => {});
      }
      toast.error(err instanceof Error ? err.message : "Sync failed. Please try again.");
    } finally {
      setIsSyncingGoogleFit(false);
    }
  }, [currentUser, updateUserProfile, queryClient]);

  return (
      <Dashboard
        userName={userProfile?.displayName ?? currentUser?.displayName}
        todaySteps={summary.todaySteps}
        stepsGoal={STEPS_GOAL}
        todayCalories={summary.todayCalories}
        caloriesGoal={CALORIES_GOAL}
        todayDistanceMeters={summary.todayDistanceMeters}
        distanceGoalMeters={DISTANCE_GOAL_METERS}
        weeklyBarPercentages={summary.weeklyBarPercentages}
        weeklyStepCounts={summary.weeklyStepCounts}
        weeklyDayLabels={summary.weeklyDayLabels}
        googleFitConnected={Boolean(userProfile?.googleFitConnected)}
        onConnectGoogleFit={handleConnectGoogleFit}
        onSyncGoogleFit={handleSyncGoogleFit}
        isSyncingGoogleFit={isSyncingGoogleFit}
      />
  );
}
