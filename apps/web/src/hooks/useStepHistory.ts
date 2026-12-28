import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { getUserDailyActivity } from "@/lib/firestoreService";
import { syncGoogleFitNow } from "@/lib/googleFitService";
import { post } from "@/lib/teamCodeService";
import { addDays, mergeDays, toYMD, type HistoryDay } from "@/lib/stepHistory";

type HistoryResponse = {
  days: Record<string, HistoryDay>;
  /** False while older days are still missing; the next read continues. */
  complete: boolean;
  /** Newest step record Google Health holds. */
  latest: { time: string; platform: string | null } | null;
};

/** Fit & Lit's own recent days, plus about 13 months from Google Health. */
export function useStepHistory() {
  const { currentUser, userProfile, updateUserProfile } = useAuth();
  const queryClient = useQueryClient();
  const uid = currentUser?.uid;
  const today = toYMD(new Date());

  const logs = useQuery({
    queryKey: ["dailyActivityLogs", uid, "history", today],
    queryFn: () => getUserDailyActivity(uid!, addDays(today, -31), today),
    enabled: Boolean(uid),
  });

  const history = useQuery({
    queryKey: ["stepHistory", uid],
    queryFn: async () =>
      post<HistoryResponse>("/api/activity-history/me", await currentUser!.getIdToken()),
    enabled: Boolean(uid && userProfile?.googleFitConnected),
    staleTime: 10 * 60_000,
    retry: false,
  });

  /** Sync recent days into Fit & Lit, then read Google Health again. */
  const sync = useCallback(async () => {
    if (!currentUser) return;
    const idToken = await currentUser.getIdToken();
    await syncGoogleFitNow(idToken).finally(() => updateUserProfile({}).catch(() => {}));
    await queryClient.invalidateQueries({ queryKey: ["dailyActivityLogs"] });
    // The sync itself worked, so a history failure only shows the page's own notice.
    const key = ["stepHistory", currentUser.uid];
    await post<HistoryResponse>("/api/activity-history/me", idToken, { refresh: true }).then(
      (fresh) => queryClient.setQueryData(key, fresh),
      () => queryClient.invalidateQueries({ queryKey: key })
    );
  }, [currentUser, updateUserProfile, queryClient]);

  const days = useMemo(
    () => mergeDays(logs.data ?? [], history.data?.days),
    [logs.data, history.data]
  );
  return { today, days, logs, history, sync };
}
