import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { phasesApi } from '@/core/api/endpoints/phases.api';
import { useToast } from '@/ui/components/shared/toast';

export function usePhasesForTask(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['phases', taskUuid],
    queryFn: () => phasesApi.listForTask(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useTransitionPhase() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ phaseUuid, toStatus, comment }: { phaseUuid: string; toStatus: string; comment?: string }) =>
      phasesApi.transition(phaseUuid, { toStatus, comment }),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['phases'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      success(`Phase moved to ${data.status.replace(/_/g, ' ').toLowerCase()}`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateStep() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ stepUuid, patch }: { stepUuid: string; patch: { assigneeUuid?: string | null; estimatedMinutes?: number } }) =>
      phasesApi.updateStep(stepUuid, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['phases'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      success('Step updated');
    },
    onError: (err) => error((err as Error).message),
  });
}
