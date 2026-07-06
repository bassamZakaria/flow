import { apiClient } from '@/core/api/client';
import {
  StandupData,
  StandupHistoryBatchItem,
  StandupHistoryItem,
} from '@/core/types/standup';

export const standupApi = {
  generate: (workspaceUuid: string, date: string) =>
    apiClient.post<StandupData>(
      `/workspaces/${workspaceUuid}/standup/generate?date=${date}`,
    ),

  history: (workspaceUuid: string) =>
    apiClient.get<StandupHistoryItem[]>(
      `/workspaces/${workspaceUuid}/standup/history`,
    ),

  historyBatch: (workspaceUuid: string, days = 14) =>
    apiClient.get<StandupHistoryBatchItem[]>(
      `/workspaces/${workspaceUuid}/standup/history/batch?days=${days}`,
    ),

  report: (workspaceUuid: string, uuid: string) =>
    apiClient.get<{ parsed: StandupData }>(
      `/workspaces/${workspaceUuid}/standup/reports/${uuid}`,
    ),
};
