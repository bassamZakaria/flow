import { useQuery } from '@tanstack/react-query';
import { activityApi } from '@/core/api/endpoints/activity.api';

export function useActivity(params?: { entityType?: string; entityId?: number; projectUuid?: string }) {
  return useQuery({
    queryKey: ['activity', params],
    queryFn: () => activityApi.list(params),
    enabled: params?.entityId != null || params?.projectUuid != null,
  });
}
