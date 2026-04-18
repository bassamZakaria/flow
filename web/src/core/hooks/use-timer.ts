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
