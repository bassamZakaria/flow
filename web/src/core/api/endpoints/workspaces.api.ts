import { apiClient } from '@/core/api/client';
import { Workspace } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export const workspacesApi = {
  list: (params?: { page?: number; pageSize?: number }) =>
    apiClient.get<Paginated<Workspace>>('/workspaces', params),
  get: (uuid: string) => apiClient.get<Workspace>(`/workspaces/${uuid}`),
  create: (body: { name: string; ownerUuid: string; description?: string }) =>
    apiClient.post<Workspace>('/workspaces', body),
};
