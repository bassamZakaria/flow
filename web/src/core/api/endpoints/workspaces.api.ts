import { apiClient } from '@/core/api/client';
import { User, Workspace, WorkspaceMember } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export const workspacesApi = {
  list: (params?: { page?: number; pageSize?: number }) =>
    apiClient.get<Paginated<Workspace>>('/workspaces', params),
  get: (uuid: string) => apiClient.get<Workspace>(`/workspaces/${uuid}`),
  create: (body: { name: string; ownerUuid: string; description?: string }) =>
    apiClient.post<Workspace>('/workspaces', body),

  listMembers: (workspaceUuid: string) =>
    apiClient.get<WorkspaceMember[]>(`/workspaces/${workspaceUuid}/members`),
  addMember: (workspaceUuid: string, body: { userUuid: string; role?: string }) =>
    apiClient.post<WorkspaceMember>(`/workspaces/${workspaceUuid}/members`, body),
  updateMemberRole: (workspaceUuid: string, userUuid: string, body: { role: string }) =>
    apiClient.patch<WorkspaceMember>(`/workspaces/${workspaceUuid}/members/${userUuid}`, body),
  removeMember: (workspaceUuid: string, userUuid: string) =>
    apiClient.delete<void>(`/workspaces/${workspaceUuid}/members/${userUuid}`),

  // GitHub linking
  setMemberGithubLogin: (
    workspaceUuid: string,
    userUuid: string,
    body: { githubLogin: string | null },
  ) =>
    apiClient.patch<User>(
      `/workspaces/${workspaceUuid}/members/${userUuid}/github-login`,
      body,
    ),
};
