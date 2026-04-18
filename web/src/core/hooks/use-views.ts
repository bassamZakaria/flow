import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { viewsApi } from '@/core/api/endpoints/views.api';
import { useToast } from '@/ui/components/shared/toast';

export function useViewsForProject(projectUuid: string | undefined) {
  return useQuery({
    queryKey: ['views', projectUuid],
    queryFn: () => viewsApi.listForProject(projectUuid!),
    enabled: !!projectUuid,
  });
}

export function useCreateView() {
  const qc = useQueryClient();
  const { success } = useToast();
  return useMutation({
    mutationFn: ({ projectUuid, ...body }: Parameters<typeof viewsApi.create>[1] & { projectUuid: string }) =>
      viewsApi.create(projectUuid, body),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success(`View "${data.name}" saved`);
    },
  });
}

export function useDeleteView() {
  const qc = useQueryClient();
  const { success } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => viewsApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['views'], refetchType: 'all' });
      success('View deleted');
    },
  });
}
