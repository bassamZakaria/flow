import { apiClient } from '@/core/api/client';
import type { MatrixRow } from '@/core/types/permission';

export const permissionsApi = {
  get: (workspaceUuid: string) =>
    apiClient.get<{ matrix: MatrixRow[] }>(`/workspaces/${workspaceUuid}/permissions`),
  update: (workspaceUuid: string, updates: ReadonlyArray<MatrixRow>) =>
    apiClient.patch<{ matrix: MatrixRow[] }>(`/workspaces/${workspaceUuid}/permissions`, {
      updates,
    }),
};
