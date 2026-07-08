import { apiClient } from '@/core/api/client';
import type {
  ClickupHierarchySpace,
  ClickupIntegrationStatus,
  ClickupListMapping,
  ClickupMappingStatus,
  ClickupSyncConflict,
  ClickupSyncRun,
} from '@/core/types/clickup-sync';

export interface CreateClickupMappingBody {
  clickupListId: string;
  clickupListName: string;
  projectUuid?: string;
  /** Rename for the new Flow project; defaults to clickupListName when omitted. */
  projectName?: string;
}

export const clickupSyncApi = {
  getIntegration: (ws: string) =>
    apiClient.get<ClickupIntegrationStatus>(`/workspaces/${ws}/clickup-sync/integration`),
  saveIntegration: (ws: string, apiToken: string) =>
    apiClient.put<ClickupIntegrationStatus>(`/workspaces/${ws}/clickup-sync/integration`, {
      apiToken,
    }),
  deleteIntegration: (ws: string) =>
    apiClient.delete<void>(`/workspaces/${ws}/clickup-sync/integration`),
  getHierarchy: (ws: string) =>
    apiClient.get<ClickupHierarchySpace[]>(`/workspaces/${ws}/clickup-sync/hierarchy`),
  listMappings: (ws: string) =>
    apiClient.get<ClickupListMapping[]>(`/workspaces/${ws}/clickup-sync/mappings`),
  createMapping: (ws: string, body: CreateClickupMappingBody) =>
    apiClient.post<ClickupListMapping>(`/workspaces/${ws}/clickup-sync/mappings`, body),
  updateMapping: (ws: string, uuid: string, body: { statusOverrides: Record<string, string> }) =>
    apiClient.patch<ClickupListMapping>(`/workspaces/${ws}/clickup-sync/mappings/${uuid}`, body),
  deleteMapping: (ws: string, uuid: string) =>
    apiClient.delete<void>(`/workspaces/${ws}/clickup-sync/mappings/${uuid}`),
  getMappingStatuses: (ws: string, uuid: string) =>
    apiClient.get<ClickupMappingStatus[]>(
      `/workspaces/${ws}/clickup-sync/mappings/${uuid}/statuses`,
    ),
  triggerSync: (ws: string) =>
    apiClient.post<ClickupSyncRun>(`/workspaces/${ws}/clickup-sync/runs`),
  listRuns: (ws: string) => apiClient.get<ClickupSyncRun[]>(`/workspaces/${ws}/clickup-sync/runs`),
  listConflicts: (ws: string) =>
    apiClient.get<ClickupSyncConflict[]>(`/workspaces/${ws}/clickup-sync/conflicts`, {
      status: 'OPEN',
    }),
  resolveConflict: (ws: string, uuid: string, resolution: 'KEEP_FLOW' | 'TAKE_CLICKUP') =>
    apiClient.post<void>(`/workspaces/${ws}/clickup-sync/conflicts/${uuid}/resolve`, {
      resolution,
    }),
};
