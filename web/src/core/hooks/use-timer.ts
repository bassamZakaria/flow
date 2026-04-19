import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { timeTrackingApi } from '@/core/api/endpoints/time-tracking.api';
import { useToast } from '@/ui/components/shared/toast';

export function useRunningTimer(userUuid: string | undefined) {
  return useQuery({
    queryKey: ['running-timer', userUuid],
    queryFn: () => timeTrackingApi.running(userUuid!),
    enabled: !!userUuid,
    refetchInterval: 30_000,
  });
}

export function useStartTimer() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: timeTrackingApi.start,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['running-timer'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['dashboard-running'], refetchType: 'all' });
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
      void qc.invalidateQueries({ queryKey: ['running-timer'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['dashboard-running'], refetchType: 'all' });
      success(`Timer stopped — ${data.durationMinutes ?? 0} min logged`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useTimesheetWeekly(weekStart: string, userUuid?: string) {
  return useQuery({
    queryKey: ['timesheet-weekly', weekStart, userUuid],
    queryFn: () => timeTrackingApi.timesheetWeekly({ weekStart, ...(userUuid ? { userUuid } : {}) }),
  });
}

export function useDeleteTimeEntry() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => timeTrackingApi.deleteEntry(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['timesheet-weekly'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['timesheets'], refetchType: 'all' });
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
      void qc.invalidateQueries({ queryKey: ['timesheet-weekly'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['timesheets'], refetchType: 'all' });
      success('Time entry added');
    },
    onError: (err) => error((err as Error).message),
  });
}
