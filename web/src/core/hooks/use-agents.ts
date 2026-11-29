import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { agentsApi } from '@/core/api/endpoints/agents.api';

const agentsKey = (ws: string | undefined) => ['agents', ws ?? ''] as const;

export function useAgents(ws: string | undefined) {
  return useQuery({
    queryKey: agentsKey(ws),
    queryFn: () => agentsApi.list(ws!),
    enabled: !!ws,
  });
}

function useInvalidateAgents(ws: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: agentsKey(ws), refetchType: 'all' });
}

export function useCreateAgent(ws: string) {
  const invalidate = useInvalidateAgents(ws);
  return useMutation({
    mutationFn: (name: string) => agentsApi.create(ws, name),
    onSuccess: () => void invalidate(),
  });
}

export function useCreateAgentKey(ws: string) {
  const invalidate = useInvalidateAgents(ws);
  return useMutation({
    mutationFn: (agentUuid: string) => agentsApi.createKey(ws, agentUuid),
    onSuccess: () => void invalidate(),
  });
}

export function useRevokeAgentKey(ws: string) {
  const invalidate = useInvalidateAgents(ws);
  return useMutation({
    mutationFn: (v: { agentUuid: string; keyUuid: string }) =>
      agentsApi.revokeKey(ws, v.agentUuid, v.keyUuid),
    onSuccess: () => void invalidate(),
  });
}
