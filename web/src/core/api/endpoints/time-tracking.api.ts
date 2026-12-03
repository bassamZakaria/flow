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

export interface TimesheetEntry {
  uuid: string;
  taskId: number;
  taskTitle: string;
  taskNumber: number;
  projectKey: string;
  description: string | null;
  date: string;
  durationMinutes: number;
  isManual: boolean;
  startTime: string;
  endTime: string | null;
}

export interface TimesheetMember {
  userId: number;
  userUuid: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl: string | null;
  daily: Record<string, number>;
  total: number;
  entries: TimesheetEntry[];
}

export interface TimesheetWeeklyResponse {
  weekStart: string;
  weekEnd: string;
  days: string[];
  members: TimesheetMember[];
  dailyTotals: Record<string, number>;
  grandTotal: number;
}

export const timeTrackingApi = {
  start: (body: { taskUuid: string; userUuid: string; lifecycleStepKey?: string; category?: string; description?: string }) =>
    apiClient.post<TimeEntry>('/time-entries/start', body),
  stop: (uuid: string) => apiClient.post<TimeEntry>(`/time-entries/${uuid}/stop`),
  running: (userUuid: string) =>
    apiClient.get<TimeEntry | null>('/time-entries/running', { userUuid }),
  estimatesVsActuals: (params: { workspaceUuid: string; projectUuid?: string; from?: string; to?: string }) =>
    apiClient.get<EstimatesVsActualsResponse>('/time-entries/reports/estimates-vs-actuals', params),
  timesheetWeekly: (params: { workspaceUuid: string; weekStart: string; userUuid?: string }) =>
    apiClient.get<TimesheetWeeklyResponse>('/time-entries/reports/timesheet-weekly', params),
  createManual: (body: { taskUuid: string; userUuid: string; startTime: string; endTime: string; description?: string }) =>
    apiClient.post<TimeEntry>('/time-entries', body),
  deleteEntry: (uuid: string) => apiClient.delete<void>(`/time-entries/${uuid}`),
};
