import { apiClient } from '@/core/api/client';
import { TimeEntry } from '@/core/types/domain';

export interface EstimateVsActualItem {
  taskId: number;
  taskUuid: string;
  taskTitle: string;
  taskNumber: number;
  projectKey: string;
  estimatedMinutes: number;
  actualMinutes: number;
  variance: number;
  variancePercent: number | null;
}

export interface EstimatesVsActualsResponse {
  items: EstimateVsActualItem[];
  totals: {
    estimatedMinutes: number;
    actualMinutes: number;
    variance: number;
    variancePercent: number | null;
  };
}

export const timeTrackingApi = {
  start: (body: { taskUuid: string; userUuid: string; lifecycleStepKey?: string; category?: string; description?: string }) =>
    apiClient.post<TimeEntry>('/time-entries/start', body),
  stop: (uuid: string) => apiClient.post<TimeEntry>(`/time-entries/${uuid}/stop`),
  running: (userUuid: string) =>
    apiClient.get<TimeEntry | null>('/time-entries/running', { userUuid }),
  estimatesVsActuals: (params?: { projectUuid?: string; from?: string; to?: string }) =>
    apiClient.get<EstimatesVsActualsResponse>('/time-entries/reports/estimates-vs-actuals', params),
};
