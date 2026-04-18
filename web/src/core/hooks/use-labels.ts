import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { labelsApi } from '@/core/api/endpoints/labels.api';
import { useToast } from '@/ui/components/shared/toast';

export function useLabels(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['labels', workspaceUuid],
    queryFn: () => labelsApi.list(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useCreateLabel() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ workspaceUuid, name, color }: { workspaceUuid: string; name: string; color: string }) =>
      labelsApi.create(workspaceUuid, { name, color }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['labels'], refetchType: 'all' });
      success('Label created');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateLabel() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; name?: string; color?: string }) =>
      labelsApi.update(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['labels'], refetchType: 'all' });
      success('Label updated');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useDeleteLabel() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => labelsApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['labels'], refetchType: 'all' });
      success('Label deleted');
    },
    onError: (err) => error((err as Error).message),
  });
}
