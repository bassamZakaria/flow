import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { notificationsApi, type ListNotificationsParams } from '@/core/api/endpoints/notifications.api';

export function useNotifications(params: ListNotificationsParams = {}) {
  return useQuery({
    queryKey: ['notifications', 'list', params],
    queryFn: () => notificationsApi.list(params),
    refetchInterval: 15_000,
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationsApi.unreadCount(),
    refetchInterval: 15_000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => notificationsApi.markRead(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'], refetchType: 'all' });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['notifications'], refetchType: 'all' });
    },
  });
}
