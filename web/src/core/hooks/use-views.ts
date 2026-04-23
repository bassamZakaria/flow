import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { viewsApi, type CreateViewBody, type UpdateViewBody } from '@/core/api/endpoints/views.api';
import { useToast } from '@/core/toast/toast-context';
import type { SavedView } from '@/core/types/view';

const KEY = (projectUuid?: string) => ['views', projectUuid] as const;

export function useViewsForProject(projectUuid: string | undefined) {
  return useQuery({
    queryKey: KEY(projectUuid),
    queryFn: () => viewsApi.listForProject(projectUuid!),
    enabled: !!projectUuid,
  });
}

export function useViewsForWorkspace(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['views', 'workspace', workspaceUuid],
    queryFn: () => viewsApi.listForWorkspace(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useCreateWorkspaceView() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ workspaceUuid, ...body }: CreateViewBody & { workspaceUuid: string }) =>
      viewsApi.createForWorkspace(workspaceUuid, body),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success(`Workspace view "${data.name}" created`);
    },
    onError: (e: Error) => error(e.message),
  });
}

export function useView(uuid: string | undefined) {
  return useQuery({
    queryKey: ['views', 'single', uuid],
    queryFn: () => viewsApi.get(uuid!),
    enabled: !!uuid,
  });
}

export function useCreateView() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ projectUuid, ...body }: CreateViewBody & { projectUuid: string }) =>
      viewsApi.create(projectUuid, body),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success(`View "${data.name}" created`);
    },
    onError: (e: Error) => error(e.message),
  });
}

export function useUpdateView() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, ...body }: UpdateViewBody & { uuid: string }) =>
      viewsApi.update(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
    },
    onError: (e: Error) => error(e.message),
  });
}

export function useDuplicateView() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => viewsApi.duplicate(uuid),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success(`Duplicated as "${data.name}"`);
    },
    onError: (e: Error) => error(e.message),
  });
}

export function useReorderViews() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ projectUuid, orderedUuids }: { projectUuid: string; orderedUuids: string[] }) =>
      viewsApi.reorder(projectUuid, orderedUuids),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
    },
  });
}

export function useDeleteView() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => viewsApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success('View deleted');
    },
    onError: (e: Error) => error(e.message),
  });
}

/**
 * Resolves the active view for a project page.
 *  - If viewUuid is given, uses that view.
 *  - Else picks the caller's private default, then shared default, then first pinned.
 *  - Returns `undefined` while views are loading.
 */
export function useActiveView(
  projectUuid: string | undefined,
  viewUuid: string | undefined,
): { view: SavedView | null | undefined; views: SavedView[] | undefined } {
  const { data: views } = useViewsForProject(projectUuid);
  if (!views) return { view: undefined, views: undefined };

  const picked =
    (viewUuid && views.find((v) => v.uuid === viewUuid)) ||
    views.find((v) => v.visibility === 'private' && v.isDefault) ||
    views.find((v) => v.visibility === 'shared' && v.isDefault) ||
    views.find((v) => v.isPinned) ||
    views[0] ||
    null;

  return { view: picked, views };
}
