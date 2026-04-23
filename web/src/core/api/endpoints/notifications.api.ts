import { apiClient } from '@/core/api/client';

export type NotificationType =
  | 'MENTION'
  | 'COMMENT_ON_WATCHED'
  | 'ASSIGNED_TO_ME'
  | 'STATUS_CHANGED_ON_WATCHED'
  | 'WATCHER_ADDED'
  | 'TASK_REMINDER'
  | 'TIMER_POMODORO_BREAK';

export interface Notification {
  id: number;
  uuid: string;
  createdAt: string;
  updatedAt: string;
  type: NotificationType;
  entityType: string;
  entityId?: number | null;
  entityUuid?: string | null;
  projectId?: number | null;
  projectUuid?: string | null;
  payload?: string | null;
  readAt?: string | null;
  actor?: {
    uuid: string;
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
  } | null;
}

export interface ListNotificationsResponse {
  items: Notification[];
  meta: { page: number; pageSize: number; total: number };
}

export interface ListNotificationsParams {
  type?: NotificationType;
  unread?: boolean;
  page?: number;
  pageSize?: number;
}

function qs(params: Record<string, unknown>): string {
  const usp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') usp.set(k, String(v));
  }
  const s = usp.toString();
  return s ? `?${s}` : '';
}

export const notificationsApi = {
  list: (params: ListNotificationsParams = {}) =>
    apiClient.get<ListNotificationsResponse>(`/notifications${qs(params as Record<string, unknown>)}`),
  unreadCount: () => apiClient.get<{ count: number }>(`/notifications/unread-count`),
  markRead: (uuid: string) => apiClient.post<Notification>(`/notifications/${uuid}/read`, {}),
  markAllRead: () => apiClient.post<{ updated: number }>(`/notifications/read-all`, {}),
};
