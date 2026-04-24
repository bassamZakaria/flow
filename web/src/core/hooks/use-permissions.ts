import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { permissionsApi } from '@/core/api/endpoints/permissions.api';
import { PermissionKey, type MatrixRow } from '@/core/types/permission';
import { WorkspaceRole } from '@/core/types/domain';

export function usePermissionsMatrix(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['permissions', workspaceUuid],
    queryFn: () => permissionsApi.get(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useUpdatePermissions(workspaceUuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (updates: ReadonlyArray<MatrixRow>) =>
      permissionsApi.update(workspaceUuid, updates),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['permissions', workspaceUuid], refetchType: 'all' });
      void qc.invalidateQueries({
        queryKey: ['workspace-permissions-for-user', workspaceUuid],
        refetchType: 'all',
      });
    },
  });
}

/**
 * Returns a `can(key)` gate for the current user within a workspace.
 * Owner role short-circuits to true; otherwise looks up the matrix row.
 */
export function useWorkspacePermissions(
  workspaceUuid: string | undefined,
  currentUserRole: WorkspaceRole | undefined,
) {
  const { data, isLoading } = usePermissionsMatrix(workspaceUuid);
  const matrix = data?.matrix ?? [];
  const can = (key: PermissionKey): boolean => {
    if (!currentUserRole) return false;
    if (currentUserRole === WorkspaceRole.Owner) return true;
    const row = matrix.find(
      (r) => r.role === currentUserRole && r.permissionKey === key,
    );
    return !!row?.enabled;
  };
  return { can, matrix, isLoading, role: currentUserRole };
}
