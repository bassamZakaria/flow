import { apiClient } from '@/core/api/client';
import { TimeEntry } from '@/core/types/domain';

export const timeTrackingApi = {
  start: (body: { taskUuid: string; userUuid: string; description?: string }) =>
    apiClient.post<TimeEntry>('/time-entries/start', body),
  stop: (uuid: string) => apiClient.post<TimeEntry>(`/time-entries/${uuid}/stop`),
  running: (userUuid: string) =>
    apiClient.get<TimeEntry | null>('/time-entries/running', { userUuid }),
};
