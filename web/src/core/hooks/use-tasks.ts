import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTasksParams, tasksApi } from '@/core/api/endpoints/tasks.api';
import { apiClient } from '@/core/api/client';
import { useToast } from '@/core/toast/toast-context';
import { Task, TaskComment, User } from '@/core/types/domain';
import { useUndoContext } from './use-undo-context';

export function useTasksForProject(projectUuid: string | undefined, params?: ListTasksParams) {
  return useQuery({
    queryKey: ['tasks', projectUuid, params],
    queryFn: () => tasksApi.listForProject(projectUuid!, params),
    enabled: !!projectUuid,
    placeholderData: keepPreviousData,
  });
}

export function useTasksForWorkspace(
  workspaceUuid: string | undefined,
  params?: ListTasksParams,
  options?: { staleTime?: number },
) {
  return useQuery({
    queryKey: ['tasks', 'workspace', workspaceUuid, params],
    queryFn: () => tasksApi.listForWorkspace(workspaceUuid!, params),
    enabled: !!workspaceUuid,
    placeholderData: keepPreviousData,
    ...(options?.staleTime !== undefined ? { staleTime: options.staleTime } : {}),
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
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['subtasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['project-task-counts'], refetchType: 'all' });
      success(`Task "${data.title}" created`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  const { error, success } = useToast();
  const undoCtx = useUndoContext();
  return useMutation({
    mutationFn: ({ uuid, patch }: {
      uuid: string;
      patch: Parameters<typeof tasksApi.update>[1];
      previousValues?: Partial<Task>;
    }) => tasksApi.update(uuid, patch),
    // Optimistic: patch ['task', uuid] cache immediately so the panel flips before the server responds.
    onMutate: async ({ uuid, patch }) => {
      await qc.cancelQueries({ queryKey: ['task', uuid] });
      const previousTask = qc.getQueryData<Task>(['task', uuid]);
      if (previousTask) {
        qc.setQueryData<Task>(['task', uuid], { ...previousTask, ...(patch as Partial<Task>) });
      }
      return { previousTask };
    },
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      if (vars.previousValues && undoCtx) {
        const prev = vars.previousValues;
        undoCtx.push({
          label: 'Task updated',
          undo: () => {
            void tasksApi.update(vars.uuid, prev as Parameters<typeof tasksApi.update>[1]).then(() => {
              void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
              void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
            });
          },
        });
        success('Task updated', {
          label: 'Undo',
          onClick: () => undoCtx.undo(),
        });
      }
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previousTask) {
        qc.setQueryData<Task>(['task', vars.uuid], ctx.previousTask);
      }
      error((err as Error).message);
    },
    onSettled: (_data, _err, vars) => {
      void qc.invalidateQueries({ queryKey: ['task', vars.uuid], refetchType: 'all' });
    },
  });
}

export function useMoveTask() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; boardColumnUuid?: string; beforeUuid?: string; afterUuid?: string; parentTaskUuid?: string | null }) =>
      tasksApi.move(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['subtasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useSubtasks(parentUuid: string | undefined) {
  return useQuery({
    queryKey: ['subtasks', parentUuid],
    queryFn: () => tasksApi.listSubtasks(parentUuid!),
    enabled: !!parentUuid,
  });
}

export function useChecklists(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['checklists', taskUuid],
    queryFn: () => tasksApi.listChecklists(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddChecklist() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, name }: { taskUuid: string; name: string }) =>
      tasksApi.addChecklist(taskUuid, name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklists'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useAddChecklistItem() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ checklistUuid, name }: { checklistUuid: string; name: string }) =>
      tasksApi.addChecklistItem(checklistUuid, name),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklists'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateChecklistItem() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; name?: string; resolved?: boolean; assigneeUuid?: string | null }) =>
      tasksApi.updateChecklistItem(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklists'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRemoveChecklistItem() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeChecklistItem(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['checklists'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRelationships(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['relationships', taskUuid],
    queryFn: () => tasksApi.listRelationships(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddRelationship() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, targetTaskUuid, kind, label }: { taskUuid: string; targetTaskUuid: string; kind?: 'RELATES_TO' | 'DUPLICATES'; label?: string }) =>
      tasksApi.addRelationship(taskUuid, targetTaskUuid, { kind, label }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['relationships'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      // The related task's relationships list should also refresh.
      void qc.invalidateQueries({ queryKey: ['relationships', vars.targetTaskUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task', vars.targetTaskUuid], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRemoveRelationship() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeRelationship(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['relationships'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useDependencies(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['dependencies', taskUuid],
    queryFn: () => tasksApi.listDependencies(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddDependency() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, targetTaskUuid, type }: { taskUuid: string; targetTaskUuid: string; type: string }) =>
      tasksApi.addDependency(taskUuid, targetTaskUuid, type),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['dependencies'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      // The other task in the dependency pair should also refresh.
      void qc.invalidateQueries({ queryKey: ['dependencies', vars.targetTaskUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task', vars.targetTaskUuid], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRemoveDependency() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeDependency(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['dependencies'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useComments(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['comments', taskUuid],
    queryFn: () => tasksApi.listComments(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddComment() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, content, authorUuid }: { taskUuid: string; content: string; authorUuid?: string }) =>
      tasksApi.addComment(taskUuid, content, authorUuid),
    // Optimistic: prepend a placeholder comment to ['comments', taskUuid] so it appears instantly.
    onMutate: async ({ taskUuid, content }) => {
      await qc.cancelQueries({ queryKey: ['comments', taskUuid] });
      const previousComments = qc.getQueryData<TaskComment[]>(['comments', taskUuid]);
      const optimistic: TaskComment = {
        id: -Date.now(),
        uuid: `optimistic-${Date.now()}`,
        taskId: 0,
        content,
        authorId: null,
        author: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as unknown as TaskComment;
      qc.setQueryData<TaskComment[]>(['comments', taskUuid], [...(previousComments ?? []), optimistic]);
      return { previousComments };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['comments'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previousComments) {
        qc.setQueryData<TaskComment[]>(['comments', vars.taskUuid], ctx.previousComments);
      }
      error((err as Error).message);
    },
    onSettled: (_data, _err, vars) => {
      void qc.invalidateQueries({ queryKey: ['comments', vars.taskUuid], refetchType: 'all' });
    },
  });
}

export function useRemoveComment() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeComment(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['comments'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useBulkUpdateTasks() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuids, patch }: { uuids: string[]; patch: Record<string, unknown> }) =>
      apiClient.post<void>('/tasks/bulk', { uuids, patch }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      success(`${vars.uuids.length} tasks updated`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useBulkRemoveTasks() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuids: string[]) =>
      apiClient.delete<{ removed: number }>('/tasks/bulk', { uuids }),
    onSuccess: (_, uuids) => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success(`${uuids.length} task${uuids.length === 1 ? '' : 's'} deleted`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useBulkMoveTasks() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuids, parentTaskUuid }: { uuids: string[]; parentTaskUuid: string | null }) =>
      apiClient.post<{ moved: number }>('/tasks/bulk/move', { uuids, parentTaskUuid }),
    onSuccess: (_, { uuids, parentTaskUuid }) => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['subtasks'], refetchType: 'all' });
      success(
        parentTaskUuid
          ? `Moved ${uuids.length} task${uuids.length === 1 ? '' : 's'} under target`
          : `Promoted ${uuids.length} task${uuids.length === 1 ? '' : 's'} to top level`,
      );
    },
    onError: (err) => error((err as Error).message),
  });
}

export function usePermanentlyDeleteTask() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => apiClient.delete<void>(`/tasks/${uuid}/permanent`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['trash'], refetchType: 'all' });
      success('Task permanently deleted');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useTrash(projectUuid: string | undefined) {
  return useQuery({
    queryKey: ['trash', projectUuid],
    queryFn: () => tasksApi.listTrash(projectUuid!),
    enabled: !!projectUuid,
  });
}

export function useRestoreTask() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.restore(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['trash'], refetchType: 'all' });
      success('Task restored');
    },
    onError: (err) => error((err as Error).message),
  });
}

/** Soft-delete a single task (recoverable from the Trash page). */
export function useDeleteTask() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['trash'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['subtasks'], refetchType: 'all' });
      success('Task deleted');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useWatchers(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['watchers', taskUuid],
    queryFn: () => tasksApi.listWatchers(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddWatcher() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, userUuid }: { taskUuid: string; userUuid: string }) =>
      tasksApi.addWatcher(taskUuid, userUuid),
    // Optimistic: append the user to the watchers list if we can resolve them from the user cache.
    onMutate: async ({ taskUuid, userUuid }) => {
      await qc.cancelQueries({ queryKey: ['watchers', taskUuid] });
      const previousWatchers = qc.getQueryData<User[]>(['watchers', taskUuid]);
      const usersData = qc.getQueriesData<{ items: User[] }>({ queryKey: ['users'] });
      const user = usersData.flatMap(([, v]) => v?.items ?? []).find((u) => u.uuid === userUuid);
      if (user && previousWatchers) {
        qc.setQueryData<User[]>(['watchers', taskUuid], [...previousWatchers, user]);
      }
      return { previousWatchers };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['watchers'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previousWatchers) {
        qc.setQueryData<User[]>(['watchers', vars.taskUuid], ctx.previousWatchers);
      }
      error((err as Error).message);
    },
    onSettled: (_data, _err, vars) => {
      void qc.invalidateQueries({ queryKey: ['watchers', vars.taskUuid], refetchType: 'all' });
    },
  });
}

export function useRemoveWatcher() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, userUuid }: { taskUuid: string; userUuid: string }) =>
      tasksApi.removeWatcher(taskUuid, userUuid),
    // Optimistic: remove the user from the watcher list before the server responds.
    onMutate: async ({ taskUuid, userUuid }) => {
      await qc.cancelQueries({ queryKey: ['watchers', taskUuid] });
      const previousWatchers = qc.getQueryData<User[]>(['watchers', taskUuid]);
      if (previousWatchers) {
        qc.setQueryData<User[]>(['watchers', taskUuid], previousWatchers.filter((u) => u.uuid !== userUuid));
      }
      return { previousWatchers };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['watchers'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
    onError: (err, vars, ctx) => {
      if (ctx?.previousWatchers) {
        qc.setQueryData<User[]>(['watchers', vars.taskUuid], ctx.previousWatchers);
      }
      error((err as Error).message);
    },
    onSettled: (_data, _err, vars) => {
      void qc.invalidateQueries({ queryKey: ['watchers', vars.taskUuid], refetchType: 'all' });
    },
  });
}

export function useConvertToEpic() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.convertToEpic(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['subtasks'], refetchType: 'all' });
      success('Task converted to Epic');
    },
    onError: (err) => error((err as Error).message),
  });
}
