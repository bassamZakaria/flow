import { apiClient } from '@/core/api/client';
import { User } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export const usersApi = {
  list: (params?: { q?: string; isActive?: boolean; page?: number; pageSize?: number }) =>
    apiClient.get<Paginated<User>>('/users', params),
  get: (uuid: string) => apiClient.get<User>(`/users/${uuid}`),
  create: (body: { email: string; firstName: string; lastName: string }) =>
    apiClient.post<User>('/users', body),
  update: (uuid: string, body: Partial<User>) => apiClient.patch<User>(`/users/${uuid}`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/users/${uuid}`),
};
