import { useQuery } from '@tanstack/react-query';
import { activityApi } from '@/core/api/endpoints/activity.api';
import { useCurrentWorkspace } from './use-current-workspace';

export function useActivity(params?: {
  entityType?: string;
  entityId?: number;
  projectUuid?: string;
  pageSize?: number;
}) {
  const { workspace } = useCurrentWorkspace();
  const workspaceUuid = workspace?.uuid;

  return useQuery({
    queryKey: ['activity', workspaceUuid, params],
    queryFn: () => activityApi.list(workspaceUuid!, params),
    enabled: !!workspaceUuid,
  });
}
