import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lifecycleApi } from '@/core/api/endpoints/lifecycle.api';
import { useToast } from '@/ui/components/shared/toast';
import { humanizeStatus } from '@/core/utils/formatters';

export function useLifecycleSteps(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['lifecycle', taskUuid],
    queryFn: () => lifecycleApi.getSteps(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useLifecycleTransition() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, toStep }: { taskUuid: string; toStep: string }) =>
      lifecycleApi.transition(taskUuid, toStep),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['lifecycle-log'], refetchType: 'all' });
      success(`Moved to ${humanizeStatus(vars.toStep)}`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useBounceFromDemo() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, feedback }: { taskUuid: string; feedback: string | null }) =>
      lifecycleApi.bounceFromDemo(taskUuid, feedback),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['lifecycle-log'], refetchType: 'all' });
      success('Sent back to Development');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useLifecycleLog(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['lifecycle-log', taskUuid],
    queryFn: () => lifecycleApi.getLog(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useUpdateLifecycleStep() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ stepUuid, ...body }: { stepUuid: string; assigneeUuid?: string; estimatedMinutes?: number }) =>
      lifecycleApi.updateStep(stepUuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      success('Step updated');
    },
    onError: (err) => error((err as Error).message),
  });
}
