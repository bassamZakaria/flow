import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { squadsApi } from '@/core/api/endpoints/squads.api';
import { SquadRole } from '@/core/types/domain';

export function useSquads(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['squads', workspaceUuid],
    queryFn: () => squadsApi.list(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useSquadMembers(squadUuid: string | undefined) {
  return useQuery({
    queryKey: ['squad-members', squadUuid],
    queryFn: () => squadsApi.listMembers(squadUuid!),
    enabled: !!squadUuid,
  });
}

export function useCreateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: squadsApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squads'], refetchType: 'all' });
    },
  });
}

export function useUpdateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, ...body }: { uuid: string; name?: string; description?: string; color?: string }) =>
      squadsApi.update(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squads'], refetchType: 'all' });
    },
  });
}

export function useDeleteSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: squadsApi.remove,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squads'], refetchType: 'all' });
    },
  });
}

export function useAddSquadMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadUuid, userUuid, role }: { squadUuid: string; userUuid: string; role?: SquadRole }) =>
      squadsApi.addMember(squadUuid, { userUuid, role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squad-members'], refetchType: 'all' });
    },
  });
}

export function useUpdateSquadMemberRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadUuid, userUuid, role }: { squadUuid: string; userUuid: string; role: SquadRole }) =>
      squadsApi.updateMemberRole(squadUuid, userUuid, { role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squad-members'], refetchType: 'all' });
    },
  });
}

export function useRemoveSquadMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadUuid, userUuid }: { squadUuid: string; userUuid: string }) =>
      squadsApi.removeMember(squadUuid, userUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['squad-members'], refetchType: 'all' });
    },
  });
}
