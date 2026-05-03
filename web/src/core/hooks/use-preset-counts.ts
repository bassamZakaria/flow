import { useQuery } from '@tanstack/react-query';
import { tasksApi, type PresetCounts } from '@/core/api/endpoints/tasks.api';

/**
 * Live counts powering the QuickFilterBar smart-preset chips.
 * Server returns one DTO per call so we hit a single round-trip per page
 * mount, regardless of how many chips render. Kept on a 30 s stale window
 * so chips update on natural refetch cycles after task mutations
 * (use-tasks invalidations bump the query key on every mutation).
 */
export function usePresetCountsForProject(projectUuid: string | undefined) {
  return useQuery<PresetCounts>({
    queryKey: ['tasks', 'preset-counts', 'project', projectUuid],
    queryFn: () => tasksApi.presetCountsForProject(projectUuid!),
    enabled: !!projectUuid,
    staleTime: 30_000,
  });
}

export function usePresetCountsForWorkspace(workspaceUuid: string | undefined) {
  return useQuery<PresetCounts>({
    queryKey: ['tasks', 'preset-counts', 'workspace', workspaceUuid],
    queryFn: () => tasksApi.presetCountsForWorkspace(workspaceUuid!),
    enabled: !!workspaceUuid,
    staleTime: 30_000,
  });
}
