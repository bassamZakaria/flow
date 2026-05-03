import { apiClient } from '@/core/api/client';
import type { ReportDefinition, ReportResult, SavedReport } from '@/core/types/reports';

export interface CreateSavedReportBody {
  key: string;
  name: string;
  params?: Record<string, unknown>;
}

export type UpdateSavedReportBody = Partial<Pick<SavedReport, 'name' | 'params'>>;

export interface RunReportBody {
  key: string;
  params?: Record<string, unknown>;
}

export const reportsApi = {
  listDefinitions: () => apiClient.get<ReportDefinition[]>(`/reports/definitions`),

  run: (workspaceUuid: string, body: RunReportBody) =>
    apiClient.post<ReportResult>(`/workspaces/${workspaceUuid}/reports/run`, body),

  listSaved: (workspaceUuid: string) =>
    apiClient.get<SavedReport[]>(`/workspaces/${workspaceUuid}/reports/saved`),

  createSaved: (workspaceUuid: string, body: CreateSavedReportBody) =>
    apiClient.post<SavedReport>(`/workspaces/${workspaceUuid}/reports/saved`, body),

  getSaved: (uuid: string) => apiClient.get<SavedReport>(`/reports/saved/${uuid}`),

  updateSaved: (uuid: string, body: UpdateSavedReportBody) =>
    apiClient.patch<SavedReport>(`/reports/saved/${uuid}`, body),

  deleteSaved: (uuid: string) => apiClient.delete<void>(`/reports/saved/${uuid}`),

  runSaved: (uuid: string) => apiClient.post<ReportResult>(`/reports/saved/${uuid}/run`, {}),
};
