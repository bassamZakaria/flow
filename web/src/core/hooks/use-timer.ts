import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { timeTrackingApi } from '@/core/api/endpoints/time-tracking.api';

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
  return useMutation({
    mutationFn: timeTrackingApi.start,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['running-timer'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-running'] });
    },
  });
}

export function useStopTimer() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => timeTrackingApi.stop(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['running-timer'] });
      void qc.invalidateQueries({ queryKey: ['dashboard-running'] });
    },
  });
}
