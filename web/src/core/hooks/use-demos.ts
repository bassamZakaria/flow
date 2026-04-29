import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { demosApi, type ListDemosFilters } from '@/core/api/endpoints/demos.api';
import type { ConcludeDemoInput } from '@/core/types/domain';

export function useDemoSessions(filters: ListDemosFilters = {}) {
  return useQuery({
    queryKey: ['demos', filters],
    queryFn: () => demosApi.list(filters),
  });
}

export function useDemoSession(uuid: string | null) {
  return useQuery({
    queryKey: ['demo', uuid],
    queryFn: () => demosApi.getOne(uuid!),
    enabled: Boolean(uuid),
  });
}

export function useConcludeDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ConcludeDemoInput) => demosApi.conclude(input),
    onSuccess: (detail) => {
      qc.invalidateQueries({ queryKey: ['demos'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['time-entries'], refetchType: 'all' });
      for (const t of detail.tasks) {
        qc.invalidateQueries({ queryKey: ['activity', t.taskUuid], refetchType: 'all' });
      }
    },
  });
}

export function useDeleteDemo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => demosApi.remove(uuid),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['demos'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['time-entries'], refetchType: 'all' });
    },
  });
}
