import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { pullRequestsApi, LinkedTaskSummary } from '@/core/api/endpoints/pull-requests.api';
import { useToast } from '@/core/toast/toast-context';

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
      void qc.invalidateQueries({ queryKey: ['pr-lookup'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success('PR linked');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function usePrLookups(
  workspaceUuid: string | undefined,
  prs: Array<{ repo: string; number: number }>,
  enabled = true,
) {
  const queries = useQueries({
    queries: prs.map(({ repo, number }) => ({
      queryKey: ['pr-lookup', workspaceUuid, repo, number] as const,
      queryFn: () => pullRequestsApi.lookup(workspaceUuid!, repo, number),
      enabled: enabled && !!workspaceUuid,
      staleTime: 30_000,
    })),
  });

  // Build a map keyed by `${repo}#${number}` so consumers can look up linked
  // tasks for a PR in O(1) without re-walking the queries array.
  const map = new Map<string, LinkedTaskSummary[]>();
  prs.forEach((p, i) => {
    const data = queries[i]?.data;
    if (data) map.set(`${p.repo}#${p.number}`, data);
  });
  return { map, queries };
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
