import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { permissionsApi } from '@/core/api/endpoints/permissions.api';
import { PermissionKey, type MatrixRow } from '@/core/types/permission';
import { WorkspaceRole } from '@/core/types/domain';

export function usePermissionsMatrix(
  workspaceUuid: string | undefined,
  /** When provided, only Owners and Admins fire the request — the endpoint is
   *  admin-only and would otherwise return 403 (D-004). Non-admin callers still
   *  receive `data === undefined` and can fall back to default-deny. */
  currentUserRole?: WorkspaceRole,
) {
  const allowed =
    currentUserRole == null ||
    currentUserRole === WorkspaceRole.Owner ||
    currentUserRole === WorkspaceRole.Admin;
  return useQuery({
    queryKey: ['permissions', workspaceUuid],
    queryFn: () => permissionsApi.get(workspaceUuid!),
    enabled: !!workspaceUuid && allowed,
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
  const { data, isLoading } = usePermissionsMatrix(workspaceUuid, currentUserRole);
  const matrix = data?.matrix ?? [];
  const can = (key: PermissionKey): boolean => {
    // No membership row: server hasn't resolved a role yet. Be permissive on
    // the client and rely on the backend as source of truth on every mutation.
    if (currentUserRole == null) return true;
    if (currentUserRole === WorkspaceRole.Owner) return true;
    // Non-admins cannot read the matrix (admin-only endpoint). For Members and
    // Viewers we conservatively deny — backend remains the source of truth on
    // every mutation.
    if (matrix.length === 0) return false;
    const row = matrix.find(
      (r) => r.role === currentUserRole && r.permissionKey === key,
    );
    return !!row?.enabled;
  };
  return { can, matrix, isLoading, role: currentUserRole };
}
