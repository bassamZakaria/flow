import { apiClient } from '@/core/api/client';
import { Board, BoardColumn } from '@/core/types/domain';

export const boardsApi = {
  listForProject: (projectUuid: string) =>
    apiClient.get<Board[]>(`/projects/${projectUuid}/boards`),
  get: (uuid: string) => apiClient.get<Board>(`/boards/${uuid}`),
  reorderColumns: (boardUuid: string, ids: string[]) =>
    apiClient.post<void>(`/boards/${boardUuid}/columns/reorder`, { ids }),
  updateColumn: (boardUuid: string, columnUuid: string, body: Partial<Pick<BoardColumn, 'name' | 'color' | 'wipLimit'>>) =>
    apiClient.patch<BoardColumn>(`/boards/${boardUuid}/columns/${columnUuid}`, body),
};
