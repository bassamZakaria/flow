import { apiClient } from '../client';
import { TaskPullRequest } from '@/core/types/domain';

export const pullRequestsApi = {
  list: (taskUuid: string) =>
    apiClient.get<TaskPullRequest[]>(`/tasks/${taskUuid}/pull-requests`),

  add: (taskUuid: string, url: string) =>
    apiClient.post<TaskPullRequest>(`/tasks/${taskUuid}/pull-requests`, { url }),

  remove: (uuid: string) =>
    apiClient.delete<void>(`/pull-requests/${uuid}`),
};
