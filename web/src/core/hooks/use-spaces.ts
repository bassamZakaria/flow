import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { spacesApi } from '@/core/api/endpoints/spaces.api';
import { useToast } from '@/ui/components/shared/toast';

export function useHierarchy(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['hierarchy', workspaceUuid],
    queryFn: () => spacesApi.getHierarchy(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useSpaces(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['spaces', workspaceUuid],
    queryFn: () => spacesApi.listForWorkspace(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useCreateSpace() {
  const qc = useQueryClient();
  const { success } = useToast();
  return useMutation({
    mutationFn: spacesApi.create,
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['spaces'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['hierarchy'], refetchType: 'all' });
      success(`Space "${data.name}" created`);
    },
  });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  const { success } = useToast();
  return useMutation({
    mutationFn: ({ spaceUuid, ...body }: { spaceUuid: string; name: string; description?: string }) =>
      spacesApi.createFolder(spaceUuid, body),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['hierarchy'], refetchType: 'all' });
      success(`Folder "${data.name}" created`);
    },
  });
}
