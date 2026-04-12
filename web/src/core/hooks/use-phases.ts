import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { phasesApi } from '@/core/api/endpoints/phases.api';

export function usePhasesForTask(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['phases', taskUuid],
    queryFn: () => phasesApi.listForTask(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useTransitionPhase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ phaseUuid, toStatus, comment }: { phaseUuid: string; toStatus: string; comment?: string }) =>
      phasesApi.transition(phaseUuid, { toStatus, comment }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['phases'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useUpdateStep() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stepUuid, patch }: { stepUuid: string; patch: { assigneeUuid?: string | null; estimatedMinutes?: number } }) =>
      phasesApi.updateStep(stepUuid, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['phases'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
