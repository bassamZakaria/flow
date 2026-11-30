import { apiClient } from '../client';
import {
  Squad,
  SquadMember,
  SquadRole,
  SquadTreeNode,
  UserSquadLink,
} from '@/core/types/domain';

export const squadsApi = {
  list: (workspaceUuid: string) =>
    apiClient.get<{ items: Squad[]; meta: { total: number } }>('/squads', { workspaceUuid }),

  tree: (workspaceUuid: string) =>
    apiClient.get<{ items: SquadTreeNode[]; meta: { total: number } }>('/squads/tree', {
      workspaceUuid,
    }),

  listForUser: (workspaceUuid: string, userUuid: string) =>
    apiClient.get<{ items: UserSquadLink[]; totalCapacityPercent: number }>(
      `/squads/for-user/${userUuid}`,
      { workspaceUuid },
    ),

  get: (uuid: string) => apiClient.get<Squad>(`/squads/${uuid}`),

  create: (body: {
    name: string;
    workspaceUuid: string;
    description?: string;
    color?: string;
    parentUuid?: string | null;
  }) => apiClient.post<Squad>('/squads', body),

  update: (
    uuid: string,
    body: {
      name?: string;
      description?: string;
      color?: string;
      parentUuid?: string | null;
    },
  ) => apiClient.patch<Squad>(`/squads/${uuid}`, body),

  remove: (uuid: string) => apiClient.delete<void>(`/squads/${uuid}`),

  // Members
  listMembers: (squadUuid: string) =>
    apiClient.get<SquadMember[]>(`/squads/${squadUuid}/members`),

  addMember: (
    squadUuid: string,
    body: { userUuid: string; role?: SquadRole; capacityPercent?: number },
  ) => apiClient.post<SquadMember>(`/squads/${squadUuid}/members`, body),

  updateMember: (
    squadUuid: string,
    userUuid: string,
    body: { role?: SquadRole; capacityPercent?: number },
  ) => apiClient.patch<SquadMember>(`/squads/${squadUuid}/members/${userUuid}`, body),

  removeMember: (squadUuid: string, userUuid: string) =>
    apiClient.delete<void>(`/squads/${squadUuid}/members/${userUuid}`),
};
