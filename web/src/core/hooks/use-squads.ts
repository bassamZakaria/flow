import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { squadsApi } from '@/core/api/endpoints/squads.api';
import { SquadRole } from '@/core/types/domain';

function invalidateAllSquadData(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['squads'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['squad-tree'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['squad-members'], refetchType: 'all' });
  void qc.invalidateQueries({ queryKey: ['user-squads'], refetchType: 'all' });
}

export function useSquads(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['squads', workspaceUuid],
    queryFn: () => squadsApi.list(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useSquadTree(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['squad-tree', workspaceUuid],
    queryFn: () => squadsApi.tree(workspaceUuid!),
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

export function useUserSquads(workspaceUuid: string | undefined, userUuid: string | undefined) {
  return useQuery({
    queryKey: ['user-squads', workspaceUuid, userUuid],
    queryFn: () => squadsApi.listForUser(workspaceUuid!, userUuid!),
    enabled: !!workspaceUuid && !!userUuid,
  });
}

export function useCreateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: squadsApi.create,
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useUpdateSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      uuid,
      ...body
    }: {
      uuid: string;
      name?: string;
      description?: string;
      color?: string;
      parentUuid?: string | null;
    }) => squadsApi.update(uuid, body),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useReparentSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, parentUuid }: { uuid: string; parentUuid: string | null }) =>
      squadsApi.update(uuid, { parentUuid }),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useDeleteSquad() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: squadsApi.remove,
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useAddSquadMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      squadUuid,
      userUuid,
      role,
      capacityPercent,
    }: {
      squadUuid: string;
      userUuid: string;
      role?: SquadRole;
      capacityPercent?: number;
    }) => squadsApi.addMember(squadUuid, { userUuid, role, capacityPercent }),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useUpdateSquadMemberRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      squadUuid,
      userUuid,
      role,
    }: {
      squadUuid: string;
      userUuid: string;
      role: SquadRole;
    }) => squadsApi.updateMember(squadUuid, userUuid, { role }),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useUpdateMemberCapacity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      squadUuid,
      userUuid,
      capacityPercent,
    }: {
      squadUuid: string;
      userUuid: string;
      capacityPercent: number;
    }) => squadsApi.updateMember(squadUuid, userUuid, { capacityPercent }),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}

export function useRemoveSquadMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ squadUuid, userUuid }: { squadUuid: string; userUuid: string }) =>
      squadsApi.removeMember(squadUuid, userUuid),
    onSuccess: () => invalidateAllSquadData(qc),
  });
}
