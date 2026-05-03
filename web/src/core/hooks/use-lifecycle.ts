import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lifecycleApi } from '@/core/api/endpoints/lifecycle.api';
import { useToast } from '@/core/toast/toast-context';
import { humanizeStatus } from '@/core/utils/formatters';
import type { GroupedLifecycle, TaskLifecycleStep, User } from '@/core/types/domain';
import type { Paginated } from '@/core/types/api';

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
    mutationFn: ({ taskUuid, toStep, override }: { taskUuid: string; toStep: string; override?: boolean }) =>
      lifecycleApi.transition(taskUuid, toStep, { override }),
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

export function useStartLifecycleStep() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ stepUuid }: { stepUuid: string }) => lifecycleApi.startStep(stepUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['lifecycle'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['lifecycle-log'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['activity'], refetchType: 'all' });
      success('Step started');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateLifecycleStep() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ stepUuid, ...body }: { stepUuid: string; assigneeUuids?: string[]; estimatedMinutes?: number }) =>
      lifecycleApi.updateStep(stepUuid, body),
    // Optimistic: patch the step inside every cached ['lifecycle', taskUuid]
    // so the panel reflects the new estimate/assignees before the server responds.
    onMutate: async ({ stepUuid, estimatedMinutes, assigneeUuids }) => {
      await qc.cancelQueries({ queryKey: ['lifecycle'] });
      // Resolve assignees from the cached user list so we can patch the full
      // User objects (avatar, name) — the picker reads the same cache.
      let nextAssignees: User[] | undefined;
      let nextAssigneeIds: string[] | null | undefined;
      if (assigneeUuids !== undefined) {
        const usersCache = qc.getQueryData<Paginated<User>>(['users']);
        const resolved = assigneeUuids
          .map((uuid) => usersCache?.items.find((u) => u.uuid === uuid))
          .filter((u): u is User => !!u);
        nextAssignees = resolved;
        nextAssigneeIds = resolved.length ? resolved.map((u) => String(u.id)) : null;
      }
      const snapshots = qc.getQueriesData<GroupedLifecycle>({ queryKey: ['lifecycle'] });
      snapshots.forEach(([key, value]) => {
        if (!value) return;
        const patched: GroupedLifecycle = {
          ...value,
          phases: value.phases.map((phase) => ({
            ...phase,
            steps: phase.steps.map((s: TaskLifecycleStep) => {
              if (s.uuid !== stepUuid) return s;
              const next: TaskLifecycleStep = { ...s };
              if (estimatedMinutes !== undefined) next.estimatedMinutes = estimatedMinutes;
              if (assigneeUuids !== undefined) {
                next.assignees = nextAssignees ?? [];
                next.assigneeIds = nextAssigneeIds ?? null;
              }
              return next;
            }),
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
