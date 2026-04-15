import { apiClient } from '@/core/api/client';

export interface SavedView {
  id: number;
  uuid: string;
  projectId: number;
  name: string;
  description?: string | null;
  filters: string; // JSON
  isDefault: boolean;
  icon?: string | null;
  color?: string | null;
  createdAt: string;
}

export const viewsApi = {
  listForProject: (projectUuid: string) =>
    apiClient.get<SavedView[]>(`/projects/${projectUuid}/views`),
  create: (projectUuid: string, body: { name: string; filters: string; description?: string; icon?: string; color?: string; isDefault?: boolean }) =>
    apiClient.post<SavedView>(`/projects/${projectUuid}/views`, body),
  update: (uuid: string, body: Partial<{ name: string; filters: string; description: string; icon: string; color: string; isDefault: boolean }>) =>
    apiClient.patch<SavedView>(`/views/${uuid}`, body),
  remove: (uuid: string) =>
    apiClient.delete<void>(`/views/${uuid}`),
};
