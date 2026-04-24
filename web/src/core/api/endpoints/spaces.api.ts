import { apiClient } from '@/core/api/client';
import { Space, Folder, Project } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export interface HierarchySpace extends Space {
  folders: (Folder & { projects: Project[] })[];
  projects: Project[]; // folderless projects
}

export const spacesApi = {
  listForWorkspace: (workspaceUuid: string) =>
    apiClient.get<Paginated<Space>>(`/workspaces/${workspaceUuid}/spaces`),
  get: (uuid: string) => apiClient.get<Space>(`/spaces/${uuid}`),
  create: (body: { workspaceUuid: string; name: string; description?: string; color?: string; icon?: string }) =>
    apiClient.post<Space>(`/workspaces/${body.workspaceUuid}/spaces`, body),
  update: (uuid: string, body: Partial<{ name: string; description: string; color: string; icon: string }>) =>
    apiClient.patch<Space>(`/spaces/${uuid}`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/spaces/${uuid}`),

  // Folders
  listFolders: (spaceUuid: string) =>
    apiClient.get<Folder[]>(`/spaces/${spaceUuid}/folders`),
  createFolder: (spaceUuid: string, body: { name: string; description?: string }) =>
    apiClient.post<Folder>(`/spaces/${spaceUuid}/folders`, body),
  updateFolder: (uuid: string, body: Partial<{ name: string; description: string }>) =>
    apiClient.patch<Folder>(`/folders/${uuid}`, body),
  removeFolder: (uuid: string) => apiClient.delete<void>(`/folders/${uuid}`),

  // Hierarchy
  getHierarchy: (workspaceUuid: string) =>
    apiClient.get<{ spaces: HierarchySpace[] }>(`/workspaces/${workspaceUuid}/hierarchy`),
};
