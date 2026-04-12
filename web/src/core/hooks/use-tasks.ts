import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTasksParams, tasksApi } from '@/core/api/endpoints/tasks.api';

export function useTasksForProject(projectUuid: string | undefined, params?: ListTasksParams) {
  return useQuery({
    queryKey: ['tasks', projectUuid, params],
    queryFn: () => tasksApi.listForProject(projectUuid!, params),
    enabled: !!projectUuid,
  });
}

export function useTask(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['task', taskUuid],
    queryFn: () => tasksApi.get(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: tasksApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, patch }: { uuid: string; patch: Parameters<typeof tasksApi.update>[1] }) =>
      tasksApi.update(uuid, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['task'] });
    },
  });
}

export function useMoveTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; boardColumnUuid: string; beforeUuid?: string; afterUuid?: string }) =>
      tasksApi.move(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
