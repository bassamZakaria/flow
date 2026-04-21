import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { pullRequestsApi } from '@/core/api/endpoints/pull-requests.api';
import { useToast } from '@/ui/components/shared/toast';

export function usePullRequests(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['pull-requests', taskUuid],
    queryFn: () => pullRequestsApi.list(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useAddPullRequest() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, url }: { taskUuid: string; url: string }) =>
      pullRequestsApi.add(taskUuid, url),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pull-requests'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success('PR linked');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRemovePullRequest() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => pullRequestsApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['pull-requests'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success('PR unlinked');
    },
    onError: (err) => error((err as Error).message),
  });
}
