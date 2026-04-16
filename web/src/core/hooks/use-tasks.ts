import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListTasksParams, tasksApi } from '@/core/api/endpoints/tasks.api';
import { apiClient } from '@/core/api/client';
import { useToast } from '@/ui/components/shared/toast';
import { Task } from '@/core/types/domain';
import { useUndoContext } from './use-undo-context';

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
      void qc.invalidateQueries({ queryKey: ['subtasks'] });
      void qc.invalidateQueries({ queryKey: ['project-task-counts'] });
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
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['task'] });
      if (vars.previousValues && undoCtx) {
        const prev = vars.previousValues;
        undoCtx.push({
          label: 'Task updated',
          undo: () => {
            void tasksApi.update(vars.uuid, prev as Parameters<typeof tasksApi.update>[1]).then(() => {
              void qc.invalidateQueries({ queryKey: ['tasks'] });
              void qc.invalidateQueries({ queryKey: ['task'] });
            });
          },
        });
        success('Task updated', {
          label: 'Undo',
          onClick: () => undoCtx.undo(),
        });
      }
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
  return useMutation({
    mutationFn: ({ taskUuid, name }: { taskUuid: string; name: string }) =>
      tasksApi.addChecklist(taskUuid, name),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['checklists'] }); },
  });
}

export function useAddChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ checklistUuid, name }: { checklistUuid: string; name: string }) =>
      tasksApi.addChecklistItem(checklistUuid, name),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['checklists'] }); },
  });
}

export function useUpdateChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; name?: string; resolved?: boolean; assigneeUuid?: string | null }) =>
      tasksApi.updateChecklistItem(uuid, body),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['checklists'] }); },
  });
}

export function useRemoveChecklistItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeChecklistItem(uuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['checklists'] }); },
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
  return useMutation({
    mutationFn: ({ taskUuid, targetTaskUuid, label }: { taskUuid: string; targetTaskUuid: string; label?: string }) =>
      tasksApi.addRelationship(taskUuid, targetTaskUuid, label),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['relationships'] }); },
  });
}

export function useRemoveRelationship() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeRelationship(uuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['relationships'] }); },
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
  return useMutation({
    mutationFn: ({ taskUuid, targetTaskUuid, type }: { taskUuid: string; targetTaskUuid: string; type: string }) =>
      tasksApi.addDependency(taskUuid, targetTaskUuid, type),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dependencies'] }); },
  });
}

export function useRemoveDependency() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeDependency(uuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['dependencies'] }); },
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
  return useMutation({
    mutationFn: ({ taskUuid, content, authorUuid }: { taskUuid: string; content: string; authorUuid?: string }) =>
      tasksApi.addComment(taskUuid, content, authorUuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['comments'] }); },
  });
}

export function useRemoveComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.removeComment(uuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['comments'] }); },
  });
}

export function useBulkUpdateTasks() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuids, patch }: { uuids: string[]; patch: Record<string, unknown> }) =>
      apiClient.post<void>('/tasks/bulk', { uuids, ...patch }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      success(`${vars.uuids.length} tasks updated`);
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
  return useMutation({
    mutationFn: ({ taskUuid, userUuid }: { taskUuid: string; userUuid: string }) =>
      tasksApi.addWatcher(taskUuid, userUuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['watchers'] }); },
  });
}

export function useRemoveWatcher() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskUuid, userUuid }: { taskUuid: string; userUuid: string }) =>
      tasksApi.removeWatcher(taskUuid, userUuid),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['watchers'] }); },
  });
}

export function useConvertToEpic() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => tasksApi.convertToEpic(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      success('Task converted to Epic');
    },
    onError: (err) => error((err as Error).message),
  });
}
