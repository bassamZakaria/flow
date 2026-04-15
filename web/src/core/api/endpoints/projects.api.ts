import { apiClient } from '@/core/api/client';
import { Project } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export const projectsApi = {
  listForWorkspace: (workspaceUuid: string) =>
    apiClient.get<Paginated<Project>>(`/workspaces/${workspaceUuid}/projects`),
  get: (uuid: string) => apiClient.get<Project>(`/projects/${uuid}`),
  create: (body: { workspaceUuid: string; name: string; key: string; description?: string; spaceUuid?: string; folderUuid?: string }) =>
    apiClient.post<Project>('/projects', body),
};
