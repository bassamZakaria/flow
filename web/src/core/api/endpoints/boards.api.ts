import { apiClient } from '@/core/api/client';
import { Board } from '@/core/types/domain';

export const boardsApi = {
  listForProject: (projectUuid: string) =>
    apiClient.get<Board[]>(`/projects/${projectUuid}/boards`),
  get: (uuid: string) => apiClient.get<Board>(`/boards/${uuid}`),
};
