import { useQuery } from '@tanstack/react-query';
import { boardsApi } from '@/core/api/endpoints/boards.api';

export function useBoardsForProject(projectUuid: string | undefined) {
  return useQuery({
    queryKey: ['boards', projectUuid],
    queryFn: () => boardsApi.listForProject(projectUuid!),
    enabled: !!projectUuid,
  });
}

export function useBoard(boardUuid: string | undefined) {
  return useQuery({
    queryKey: ['board', boardUuid],
    queryFn: () => boardsApi.get(boardUuid!),
    enabled: !!boardUuid,
  });
}
