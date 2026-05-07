import { useMutation, useQueryClient } from '@tanstack/react-query';
import { pullRequestsApi } from '@/core/api/endpoints/pull-requests.api';
import { useToast } from '@/core/toast/toast-context';

export function useLinkPrMutation() {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, url }: { taskUuid: string; url: string }) =>
      pullRequestsApi.add(taskUuid, url),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['daily-plan'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['pull-requests'], refetchType: 'all' });
    },
    onError: (err) => error((err as Error).message),
  });
}
