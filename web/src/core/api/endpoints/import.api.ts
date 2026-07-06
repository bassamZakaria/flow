import { apiClient } from '@/core/api/client';

export interface ImportResult {
  counts: Record<string, { created: number; updated: number }>;
  errors: Array<{ entity: string; id?: string; message: string }>;
}

export const importApi = {
  clickup: (workspaceUuid: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.postForm<ImportResult>(
      `/workspaces/${workspaceUuid}/import/clickup`,
      form,
    );
  },
};
