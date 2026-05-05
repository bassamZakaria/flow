import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { workflowsApi } from '@/core/api/endpoints/workflows.api';

export function useProjectWorkflowAssignment(
  projectUuid: string | undefined,
  /** Endpoint requires WorkflowsView permission. Pass `false` for callers that
   *  cannot read workflows so we don't generate 403 noise. */
  enabled: boolean = true,
) {
  return useQuery({
    queryKey: ['project-workflow-assignment', projectUuid],
    queryFn: () => workflowsApi.getProjectAssignment(projectUuid!),
    enabled: !!projectUuid && enabled,
  });
}

export function useProjectMigrationPreview(
  projectUuid: string | undefined,
  targetVersionUuid: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ['project-migration-preview', projectUuid, targetVersionUuid],
    queryFn: () => workflowsApi.previewProjectMigration(projectUuid!, targetVersionUuid!),
    enabled: enabled && !!projectUuid && !!targetVersionUuid,
  });
}

export function useAssignProjectWorkflow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectUuid,
      workflowUuid,
      workflowVersionUuid,
    }: {
      projectUuid: string;
      workflowUuid: string;
      workflowVersionUuid?: string;
    }) => workflowsApi.assignToProject(projectUuid, workflowUuid, workflowVersionUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
    },
  });
}

export function useMigrateProjectTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      projectUuid,
      targetVersionUuid,
      taskUuids,
      stepMapping,
    }: {
      projectUuid: string;
      targetVersionUuid: string;
      taskUuids: string[];
      stepMapping?: Record<string, string>;
    }) =>
      workflowsApi.migrateProjectTasks(projectUuid, targetVersionUuid, taskUuids, stepMapping),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
    },
  });
}

export function useWorkflowMigrationImpact(
  workflowUuid: string | undefined,
  targetVersionUuid: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: ['workflow-migration-impact', workflowUuid, targetVersionUuid],
    queryFn: () => workflowsApi.previewWorkflowMigration(workflowUuid!, targetVersionUuid!),
    enabled: enabled && !!workflowUuid && !!targetVersionUuid,
  });
}

export function useMigrateWorkflowTasks() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      workflowUuid,
      targetVersionUuid,
      stepMapping,
      onlyProjectUuids,
    }: {
      workflowUuid: string;
      targetVersionUuid: string;
      stepMapping?: Record<string, string>;
      onlyProjectUuids?: string[];
    }) =>
      workflowsApi.migrateWorkflowTasks(
        workflowUuid,
        targetVersionUuid,
        stepMapping,
        onlyProjectUuids,
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ refetchType: 'all' });
    },
  });
}

export function useWorkflowVersionTree(
  versionUuid: string | undefined,
  enabled: boolean = true,
) {
  return useQuery({
    queryKey: ['workflow-version-tree', versionUuid],
    queryFn: () => workflowsApi.getTree(versionUuid!),
    enabled: !!versionUuid && enabled,
  });
}
