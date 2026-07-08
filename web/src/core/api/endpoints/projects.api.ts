import { apiClient } from '@/core/api/client';
import { Project } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export const projectsApi = {
  listForWorkspace: (workspaceUuid: string) =>
    apiClient.get<Paginated<Project>>(`/workspaces/${workspaceUuid}/projects`),
  get: (uuid: string) => apiClient.get<Project>(`/projects/${uuid}`),
  create: (body: { workspaceUuid: string; spaceUuid: string; name: string; key: string; description?: string; folderUuid?: string }) =>
    apiClient.post<Project>('/projects', body),
  update: (uuid: string, body: { name?: string; description?: string; color?: string }) =>
    apiClient.patch<Project>(`/projects/${uuid}`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/projects/${uuid}`),
  restore: (uuid: string) => apiClient.post<Project>(`/projects/${uuid}/restore`, {}),
  listTrash: (workspaceUuid: string) =>
    apiClient.get<Project[]>(`/workspaces/${workspaceUuid}/projects/trash`),
};
