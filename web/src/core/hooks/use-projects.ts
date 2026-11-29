import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectsApi } from '@/core/api/endpoints/projects.api';

export function useProjectsForWorkspace(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['projects', workspaceUuid],
    queryFn: () => projectsApi.listForWorkspace(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useProject(projectUuid: string | undefined) {
  return useQuery({
    queryKey: ['project', projectUuid],
    queryFn: () => projectsApi.get(projectUuid!),
    enabled: !!projectUuid,
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: projectsApi.create,
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['projects', vars.workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['hierarchy', vars.workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useRenameProject(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, name }: { uuid: string; name: string }) =>
      projectsApi.update(uuid, { name }),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['projects', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['project', vars.uuid], refetchType: 'all' });
    },
  });
}

export function useDeleteProject(_workspaceUuid?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => projectsApi.remove(uuid),
    // A deleted project removes its tasks from every view, so refetch broadly.
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
    },
  });
}

export function useRestoreProject(_workspaceUuid?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => projectsApi.restore(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
    },
  });
}

export function useDeletedProjects(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['projects-trash', workspaceUuid],
    queryFn: () => projectsApi.listTrash(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}
