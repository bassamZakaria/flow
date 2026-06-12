import { useEffect, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { clickupSyncApi, type CreateClickupMappingBody } from '@/core/api/endpoints/clickup-sync.api';

export function useClickupIntegration(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['clickup-integration', workspaceUuid],
    queryFn: () => clickupSyncApi.getIntegration(workspaceUuid!),
    enabled: Boolean(workspaceUuid),
  });
}

export function useSaveClickupIntegration(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (apiToken: string) => clickupSyncApi.saveIntegration(workspaceUuid!, apiToken),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-integration', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useDeleteClickupIntegration(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => clickupSyncApi.deleteIntegration(workspaceUuid!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-integration', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['clickup-mappings', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['clickup-runs', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useClickupHierarchy(workspaceUuid: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['clickup-hierarchy', workspaceUuid],
    queryFn: () => clickupSyncApi.getHierarchy(workspaceUuid!),
    enabled: Boolean(workspaceUuid) && enabled,
    staleTime: 60_000,
  });
}

export function useClickupMappings(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['clickup-mappings', workspaceUuid],
    queryFn: () => clickupSyncApi.listMappings(workspaceUuid!),
    enabled: Boolean(workspaceUuid),
  });
}

export function useCreateClickupMapping(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateClickupMappingBody) =>
      clickupSyncApi.createMapping(workspaceUuid!, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-mappings', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['projects'], refetchType: 'all' });
    },
  });
}

export function useUpdateClickupMapping(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, statusOverrides }: { uuid: string; statusOverrides: Record<string, string> }) =>
      clickupSyncApi.updateMapping(workspaceUuid!, uuid, { statusOverrides }),
    onSuccess: (_data, vars) => {
      void qc.invalidateQueries({ queryKey: ['clickup-mappings', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['clickup-mapping-statuses', vars.uuid], refetchType: 'all' });
    },
  });
}

export function useDeleteClickupMapping(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => clickupSyncApi.deleteMapping(workspaceUuid!, uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-mappings', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useClickupMappingStatuses(
  workspaceUuid: string | undefined,
  mappingUuid: string | undefined,
) {
  return useQuery({
    queryKey: ['clickup-mapping-statuses', mappingUuid],
    queryFn: () => clickupSyncApi.getMappingStatuses(workspaceUuid!, mappingUuid!),
    enabled: Boolean(workspaceUuid) && Boolean(mappingUuid),
  });
}

export function useClickupRuns(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['clickup-runs', workspaceUuid],
    queryFn: () => clickupSyncApi.listRuns(workspaceUuid!),
    enabled: Boolean(workspaceUuid),
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'RUNNING') ? 2000 : false),
  });

  // When a run finishes, refresh everything the sync may have changed.
  const wasRunning = useRef(false);
  const running = Boolean(query.data?.some((r) => r.status === 'RUNNING'));
  useEffect(() => {
    if (wasRunning.current && !running) {
      void qc.invalidateQueries({ queryKey: ['clickup-conflicts', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['clickup-integration', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    }
    wasRunning.current = running;
  }, [running, qc, workspaceUuid]);

  return query;
}

export function useTriggerClickupSync(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => clickupSyncApi.triggerSync(workspaceUuid!),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-runs', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useClickupConflicts(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['clickup-conflicts', workspaceUuid],
    queryFn: () => clickupSyncApi.listConflicts(workspaceUuid!),
    enabled: Boolean(workspaceUuid),
  });
}

export function useResolveClickupConflict(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, resolution }: { uuid: string; resolution: 'KEEP_FLOW' | 'TAKE_CLICKUP' }) =>
      clickupSyncApi.resolveConflict(workspaceUuid!, uuid, resolution),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['clickup-conflicts', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
    },
  });
}
