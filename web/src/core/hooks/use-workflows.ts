import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';
import type { WorkflowStatus } from '@/core/types/workflow';
import { useCurrentWorkspace } from './use-current-workspace';

const KEY = ['workflows'] as const;

export function useWorkflows(filter: { status?: WorkflowStatus; includeSystem?: boolean } = {}) {
  const { workspace } = useCurrentWorkspace();
  return useQuery({
    queryKey: [...KEY, workspace?.uuid, filter],
    queryFn: () => workflowsApi.list(workspace!.uuid, filter),
    enabled: !!workspace?.uuid,
  });
}

export function useWorkflow(uuid: string | undefined) {
  return useQuery({
    queryKey: [...KEY, uuid],
    queryFn: () => workflowsApi.get(uuid!),
    enabled: !!uuid,
  });
}

export function useCreateWorkflow() {
  const qc = useQueryClient();
  const { workspace } = useCurrentWorkspace();
  return useMutation({
    mutationFn: (input: Parameters<typeof workflowsApi.create>[1]) =>
      workflowsApi.create(workspace!.uuid, input),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' }),
  });
}

export function usePatchWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, patch }: { uuid: string; patch: Parameters<typeof workflowsApi.patch>[1] }) =>
      workflowsApi.patch(uuid, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' }),
  });
}

export function useDeleteWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: workflowsApi.remove,
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' }),
  });
}

export function usePublishWorkflowVersion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: workflowsApi.publish,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['workflow-version'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['workflow-versions'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['project-workflow-assignment'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['project-migration-preview'], refetchType: 'all' });
    },
  });
}

export function useSetEnforceConnections() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowUuid, enabled }: { workflowUuid: string; enabled: boolean }) =>
      workflowsApi.setEnforceConnections(workflowUuid, enabled),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' }),
  });
}

export function useSetAutoMigrateOnPublish() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ workflowUuid, enabled }: { workflowUuid: string; enabled: boolean }) =>
      workflowsApi.setAutoMigrateOnPublish(workflowUuid, enabled),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY, refetchType: 'all' }),
  });
}

export function useCreateWorkflowVersion(workflowUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => workflowsApi.createDraft(workflowUuid!),
    onSuccess: (newVersion) => {
      void qc.invalidateQueries({ queryKey: ['workflow-version'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['workflow-versions'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: [...KEY, workflowUuid], refetchType: 'all' });
      return newVersion;
    },
  });
}
