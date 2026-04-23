import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lifecycleApi } from '@/core/api/endpoints/lifecycle.api';
import { useToast } from '@/core/toast/toast-context';
import { humanizeStatus } from '@/core/utils/formatters';
import type { GroupedLifecycle, TaskLifecycleStep } from '@/core/types/domain';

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
      void qc.invalidateQueries({ queryKey: ['review-rounds'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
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
      void qc.invalidateQueries({ queryKey: ['review-rounds'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
      success('Sent back to Development');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useMarkDeployed() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, version, deployedAt }: { taskUuid: string; version: string; deployedAt: string }) =>
      lifecycleApi.markDeployed(taskUuid, { version, deployedAt }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['lifecycle-log'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
      success('Marked as deployed');
    },
    onError: (err) => error((err as Error).message),
  });
}

function useLifecycleOverride<TVars extends { taskUuid: string }>(
  mutationFn: (vars: TVars) => Promise<GroupedLifecycle>,
  successMessage: string,
) {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['lifecycle-log'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['review-rounds'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
      success(successMessage);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useSetReviewRoundCount() {
  return useLifecycleOverride<{ taskUuid: string; count: number }>(
    ({ taskUuid, count }) => lifecycleApi.setReviewRoundCount(taskUuid, count),
    'Review rounds updated',
  );
}

export function useSetCurrentDevAttempt() {
  return useLifecycleOverride<{ taskUuid: string; attempt: number }>(
    ({ taskUuid, attempt }) => lifecycleApi.setCurrentDevAttempt(taskUuid, attempt),
    'Attempt updated',
  );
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
    // Optimistic: patch the step inside every cached ['lifecycle', taskUuid]
    // so the panel reflects the new estimate/assignee before the server responds.
    onMutate: async ({ stepUuid, estimatedMinutes }) => {
      await qc.cancelQueries({ queryKey: ['lifecycle'] });
      const snapshots = qc.getQueriesData<GroupedLifecycle>({ queryKey: ['lifecycle'] });
      snapshots.forEach(([key, value]) => {
        if (!value) return;
        const patched: GroupedLifecycle = {
          ...value,
          phases: value.phases.map((phase) => ({
            ...phase,
            steps: phase.steps.map((s: TaskLifecycleStep) =>
              s.uuid === stepUuid && estimatedMinutes !== undefined
                ? { ...s, estimatedMinutes }
                : s,
            ),
          })),
        };
        qc.setQueryData(key, patched);
      });
      return { snapshots };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
      success('Step updated');
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.snapshots) {
        ctx.snapshots.forEach(([key, value]) => qc.setQueryData(key, value));
      }
      error((err as Error).message);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
    },
  });
}
