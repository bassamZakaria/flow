import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { timeTrackingApi } from '@/core/api/endpoints/time-tracking.api';
import { useToast } from '@/core/toast/toast-context';

export function useRunningTimer(userUuid: string | undefined) {
  return useQuery({
    queryKey: ['running-timer', userUuid],
    queryFn: () => timeTrackingApi.running(userUuid!),
    enabled: !!userUuid,
    // 30s is enough freshness for the elapsed-time display (which ticks
    // client-side from `startTime` anyway). 10s burned the throttle bucket.
    refetchInterval: 30_000,
    // Pause polling while the tab is hidden — saves battery and rate-limit budget.
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnMount: 'always',
  });
}

function invalidateTimerRelatedCaches(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['running-timer'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['dashboard-running'], refetchType: 'all' });
  // Timer changes affect actual minutes rollups on the task + lifecycle step.
  void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['time-entries'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['timesheet-weekly'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['timesheets'], refetchType: 'all' });
  // Today / daily planner: the actual-minutes column rolls up from time_entry,
  // so without this invalidation the planner row goes stale on stop.
  void qc.invalidateQueries({ queryKey: ['daily-plan'], refetchType: 'all' });
}

export function useStartTimer() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: timeTrackingApi.start,
    onSuccess: () => {
      invalidateTimerRelatedCaches(qc);
      success('Timer started');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useStopTimer() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => timeTrackingApi.stop(uuid),
    onSuccess: (data) => {
      invalidateTimerRelatedCaches(qc);
      success(`Timer stopped — ${data.durationMinutes ?? 0} min logged`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useTimesheetWeekly(workspaceUuid: string | undefined, weekStart: string, userUuid?: string) {
  return useQuery({
    queryKey: ['timesheet-weekly', workspaceUuid, weekStart, userUuid],
    queryFn: () =>
      timeTrackingApi.timesheetWeekly({ workspaceUuid: workspaceUuid!, weekStart, ...(userUuid ? { userUuid } : {}) }),
    enabled: !!workspaceUuid,
  });
}

export function useDeleteTimeEntry() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => timeTrackingApi.deleteEntry(uuid),
    onSuccess: () => {
      invalidateTimerRelatedCaches(qc);
      success('Time entry deleted');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useCreateManualEntry() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: timeTrackingApi.createManual,
    onSuccess: () => {
      invalidateTimerRelatedCaches(qc);
      success('Time entry added');
    },
    onError: (err) => error((err as Error).message),
  });
}
