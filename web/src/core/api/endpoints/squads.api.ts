import { apiClient } from '../client';
import { Squad, SquadMember, SquadRole } from '@/core/types/domain';

export const squadsApi = {
  list: (workspaceUuid: string) =>
    apiClient.get<{ items: Squad[]; meta: { total: number } }>('/squads', { workspaceUuid }),

  get: (uuid: string) => apiClient.get<Squad>(`/squads/${uuid}`),

  create: (body: { name: string; workspaceUuid: string; description?: string; color?: string }) =>
    apiClient.post<Squad>('/squads', body),

  update: (uuid: string, body: { name?: string; description?: string; color?: string }) =>
    apiClient.patch<Squad>(`/squads/${uuid}`, body),

  remove: (uuid: string) => apiClient.delete<void>(`/squads/${uuid}`),

  // Members
  listMembers: (squadUuid: string) =>
    apiClient.get<SquadMember[]>(`/squads/${squadUuid}/members`),

  addMember: (squadUuid: string, body: { userUuid: string; role?: SquadRole }) =>
    apiClient.post<SquadMember>(`/squads/${squadUuid}/members`, body),

  updateMemberRole: (squadUuid: string, userUuid: string, body: { role: SquadRole }) =>
    apiClient.patch<SquadMember>(`/squads/${squadUuid}/members/${userUuid}`, body),

  removeMember: (squadUuid: string, userUuid: string) =>
    apiClient.delete<void>(`/squads/${squadUuid}/members/${userUuid}`),
};
