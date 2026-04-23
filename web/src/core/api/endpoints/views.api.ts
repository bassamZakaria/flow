import { apiClient } from '@/core/api/client';
import type { SavedView, ViewConfig, ViewType, ViewVisibility } from '@/core/types/view';

interface RawSavedView extends Omit<SavedView, 'config'> {
  config: string;
}

function parse(raw: RawSavedView): SavedView {
  return { ...raw, config: JSON.parse(raw.config) as ViewConfig };
}

export interface CreateViewBody {
  name: string;
  viewType: ViewType;
  config?: ViewConfig;
  description?: string;
  icon?: string;
  color?: string;
  visibility?: ViewVisibility;
  isPinned?: boolean;
  isDefault?: boolean;
}

export type UpdateViewBody = Partial<CreateViewBody>;

export const viewsApi = {
  listForProject: async (projectUuid: string): Promise<SavedView[]> => {
    const raw = await apiClient.get<RawSavedView[]>(`/projects/${projectUuid}/views`);
    return raw.map(parse);
  },
  get: async (uuid: string): Promise<SavedView> => {
    return parse(await apiClient.get<RawSavedView>(`/views/${uuid}`));
  },
  create: async (projectUuid: string, body: CreateViewBody): Promise<SavedView> => {
    return parse(await apiClient.post<RawSavedView>(`/projects/${projectUuid}/views`, body));
  },
  listForWorkspace: async (workspaceUuid: string): Promise<SavedView[]> => {
    const raw = await apiClient.get<RawSavedView[]>(`/workspaces/${workspaceUuid}/views`);
    return raw.map(parse);
  },
  createForWorkspace: async (workspaceUuid: string, body: CreateViewBody): Promise<SavedView> => {
    return parse(await apiClient.post<RawSavedView>(`/workspaces/${workspaceUuid}/views`, body));
  },
  update: async (uuid: string, body: UpdateViewBody): Promise<SavedView> => {
    return parse(await apiClient.patch<RawSavedView>(`/views/${uuid}`, body));
  },
  duplicate: async (uuid: string): Promise<SavedView> => {
    return parse(await apiClient.post<RawSavedView>(`/views/${uuid}/duplicate`, {}));
  },
  reorder: (projectUuid: string, orderedUuids: string[]) =>
    apiClient.post<void>(`/projects/${projectUuid}/views/reorder`, { orderedUuids }),
  remove: (uuid: string) => apiClient.delete<void>(`/views/${uuid}`),
};
