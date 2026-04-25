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
    // Dev mode / no membership row: backend WorkspaceScopeGuard short-circuits when
    // FEATURE_AUTH_ENABLED=false. Mirror that on the frontend so admin-only pages
    // remain reachable instead of self-403'ing.
    if (currentUserRole == null) return true;
    if (currentUserRole === WorkspaceRole.Owner) return true;
    const row = matrix.find(
      (r) => r.role === currentUserRole && r.permissionKey === key,
    );
    return !!row?.enabled;
  };
  return { can, matrix, isLoading, role: currentUserRole };
}
