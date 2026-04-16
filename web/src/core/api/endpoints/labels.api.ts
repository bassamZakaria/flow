import { apiClient } from '../client';
import { Label } from '@/core/types/domain';

export const labelsApi = {
  list: (workspaceUuid: string) =>
    apiClient.get<{ items: Label[]; meta: { total: number } }>(`/workspaces/${workspaceUuid}/labels`),

  create: (workspaceUuid: string, body: { name: string; color: string }) =>
    apiClient.post<Label>(`/workspaces/${workspaceUuid}/labels`, body),

  update: (uuid: string, body: { name?: string; color?: string }) =>
    apiClient.patch<Label>(`/labels/${uuid}`, body),

  remove: (uuid: string) => apiClient.delete<void>(`/labels/${uuid}`),
};
