import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTasksParams, tasksApi } from '@/core/api/endpoints/tasks.api';
import { useToast } from '@/ui/components/shared/toast';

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
  const { success, error } = useToast();
  return useMutation({
    mutationFn: tasksApi.create,
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      success(`Task "${data.title}" created`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, patch }: { uuid: string; patch: Parameters<typeof tasksApi.update>[1] }) =>
      tasksApi.update(uuid, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['task'] });
    },
    onError: (err) => error((err as Error).message),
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
