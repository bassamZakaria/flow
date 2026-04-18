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
    },
  });
}
