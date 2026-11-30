import { apiClient } from '../client';
import { TaskPullRequest } from '@/core/types/domain';
import type { LinkedTaskSummary } from '@/core/types/pull-requests';

export type { LinkedTaskSummary } from '@/core/types/pull-requests';

export const pullRequestsApi = {
  list: (taskUuid: string) =>
    apiClient.get<TaskPullRequest[]>(`/tasks/${taskUuid}/pull-requests`),

  add: (taskUuid: string, url: string) =>
    apiClient.post<TaskPullRequest>(`/tasks/${taskUuid}/pull-requests`, { url }),

  remove: (uuid: string) =>
    apiClient.delete<void>(`/pull-requests/${uuid}`),

  /** Reverse lookup: given a `(repo, number)` pair, return the tasks already
   *  linked to that PR in the current user's workspace. */
  lookup: (workspaceUuid: string, repo: string, number: number) =>
    apiClient.get<LinkedTaskSummary[]>('/pull-requests/lookup', { workspaceUuid, repo, number }),
};
