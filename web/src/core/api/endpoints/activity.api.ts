import { apiClient } from '@/core/api/client';

export interface ActivityEntry {
  id: number;
  uuid: string;
  entityType: string;
  entityId: number;
  /** Optional — present when backend serializes UUID alongside numeric id. */
  entityUuid?: string | null;
  action: string;
  actorId: number | null;
  actor?: { uuid: string; firstName: string; lastName: string } | null;
  workspaceId: number | null;
  projectId: number | null;
  /** Optional — present when backend serializes UUID alongside numeric id. */
  projectUuid?: string | null;
  oldValue?: string | null;
  newValue?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export const activityApi = {
  list: (
    workspaceUuid: string,
    params?: { entityType?: string; entityId?: number; actorUuid?: string; projectUuid?: string; page?: number; pageSize?: number },
  ) =>
    apiClient.get<{ items: ActivityEntry[]; meta: { page: number; pageSize: number; total: number } }>(
      `/workspaces/${workspaceUuid}/activity`,
      params as Record<string, unknown>,
    ),
};
