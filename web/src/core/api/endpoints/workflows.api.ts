import { apiClient } from '../client';
import type {
  Workflow,
  WorkflowVersion,
  WorkflowVersionTree,
  ValidationReport,
  MigrationPreview,
  ProjectMigrationPreview,
  WorkflowMigrationImpact,
  WorkflowMigrationResult,
  WorkflowStatus,
} from '@/core/types/workflow';

export const workflowsApi = {
  list: (workspaceUuid: string, params: { status?: WorkflowStatus; includeSystem?: boolean } = {}) =>
    apiClient.get<Workflow[]>(`/workspaces/${workspaceUuid}/workflows`, params as Record<string, unknown>),

  create: (workspaceUuid: string, input: { name: string; description?: string; color?: string; cloneFromVersionUuid?: string }) =>
    apiClient.post<Workflow>(`/workspaces/${workspaceUuid}/workflows`, input),

  get: (uuid: string) => apiClient.get<Workflow>(`/workflows/${uuid}`),

  patch: (uuid: string, patch: Partial<Pick<Workflow, 'name' | 'description' | 'color' | 'status'>>) =>
    apiClient.patch<Workflow>(`/workflows/${uuid}`, patch),

  remove: (uuid: string) => apiClient.delete(`/workflows/${uuid}`),

  listVersions: (workflowUuid: string) =>
    apiClient.get<WorkflowVersion[]>(`/workflows/${workflowUuid}/versions`),

  createDraft: (workflowUuid: string) =>
    apiClient.post<WorkflowVersion>(`/workflows/${workflowUuid}/versions`),

  getTree: (versionUuid: string) =>
    apiClient.get<WorkflowVersionTree>(`/workflow-versions/${versionUuid}`),

  bulkUpsert: (versionUuid: string, tree: Pick<WorkflowVersionTree, 'phases' | 'steps' | 'connections'>) =>
    apiClient.patch<WorkflowVersionTree>(`/workflow-versions/${versionUuid}`, {
      phases: tree.phases.map(p => ({
        uuid: p.uuid,
        name: p.name,
        color: p.color,
        position: p.position,
      })),
      steps: tree.steps.map(s => ({
        uuid: s.uuid,
        phaseUuid: s.phaseUuid,
        name: s.name,
        behaviorKind: s.behaviorKind,
        position: s.position,
        ...(s.config !== undefined ? { config: s.config } : {}),
        ...(s.canvasX !== null && s.canvasX !== undefined ? { canvasX: s.canvasX } : {}),
        ...(s.canvasY !== null && s.canvasY !== undefined ? { canvasY: s.canvasY } : {}),
      })),
      connections: tree.connections.map(c => ({
        uuid: c.uuid,
        fromStepUuid: c.fromStepUuid,
        toStepUuid: c.toStepUuid,
        ...(c.label !== null && c.label !== undefined ? { label: c.label } : {}),
      })),
    }),

  setEnforceConnections: (workflowUuid: string, enforce: boolean) =>
    apiClient.patch<Workflow>(`/workflows/${workflowUuid}`, { enforceConnections: enforce }),

  setAutoMigrateOnPublish: (workflowUuid: string, enabled: boolean) =>
    apiClient.patch<Workflow>(`/workflows/${workflowUuid}`, { autoMigrateOnPublish: enabled }),

  publish: (versionUuid: string) =>
    apiClient.post<WorkflowVersion>(`/workflow-versions/${versionUuid}/publish`),

  archive: (versionUuid: string) =>
    apiClient.post<WorkflowVersion>(`/workflow-versions/${versionUuid}/archive`),

  validate: (versionUuid: string) =>
    apiClient.get<ValidationReport>(`/workflow-versions/${versionUuid}/validate`),

  assignToProject: (projectUuid: string, workflowUuid: string, workflowVersionUuid?: string) =>
    apiClient.post(`/projects/${projectUuid}/workflow-assignment`, {
      workflowUuid,
      ...(workflowVersionUuid ? { workflowVersionUuid } : {}),
    }),

  previewMigration: (taskUuid: string, targetVersionUuid: string) =>
    apiClient.get<MigrationPreview>(`/tasks/${taskUuid}/migration-preview`, { targetVersionUuid }),

  migrateTask: (
    taskUuid: string,
    targetVersionUuid: string,
    stepMapping?: Record<string, string>,
  ) =>
    apiClient.post(`/tasks/${taskUuid}/migrate-workflow-version`, {
      targetVersionUuid,
      ...(stepMapping ? { stepMapping } : {}),
    }),

  getProjectAssignment: (projectUuid: string) =>
    apiClient.get<{ workflow: Workflow; workflowVersion: WorkflowVersion }>(`/projects/${projectUuid}/workflow-assignment`),

  previewProjectMigration: (projectUuid: string, targetVersionUuid: string) =>
    apiClient.get<ProjectMigrationPreview>(
      `/projects/${projectUuid}/migration-preview`,
      { targetVersionUuid },
    ),

  migrateProjectTasks: (
    projectUuid: string,
    targetVersionUuid: string,
    taskUuids: string[],
    stepMapping?: Record<string, string>,
  ) =>
    apiClient.post(`/projects/${projectUuid}/migrate-tasks`, {
      targetVersionUuid,
      taskUuids,
      ...(stepMapping ? { stepMapping } : {}),
    }),

  previewWorkflowMigration: (workflowUuid: string, targetVersionUuid: string) =>
    apiClient.get<WorkflowMigrationImpact>(
      `/workflows/${workflowUuid}/migration-impact`,
      { targetVersionUuid },
    ),

  migrateWorkflowTasks: (
    workflowUuid: string,
    targetVersionUuid: string,
    stepMapping?: Record<string, string>,
    onlyProjectUuids?: string[],
  ) =>
    apiClient.post<WorkflowMigrationResult>(
      `/workflows/${workflowUuid}/migrate-tasks`,
      {
        targetVersionUuid,
        ...(stepMapping ? { stepMapping } : {}),
        ...(onlyProjectUuids?.length ? { onlyProjectUuids } : {}),
      },
    ),
};
