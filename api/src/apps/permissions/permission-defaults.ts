import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey, ALL_PERMISSION_KEYS } from '@/common/enums/permission.enums';

const MEMBER_TRUE: ReadonlySet<PermissionKey> = new Set([
  PermissionKey.TasksCreate,
  PermissionKey.TasksEdit,
  PermissionKey.TasksDelete,
  PermissionKey.TasksStatus,
  PermissionKey.TasksAssign,
  PermissionKey.TasksDependencies,
  PermissionKey.CommentsWrite,
  PermissionKey.CommentsDeleteOthers,
  PermissionKey.FoldersCreate,
  PermissionKey.CyclesManage,
  PermissionKey.TimeViewOthers,
  PermissionKey.TasksViewAll,
  PermissionKey.WorkflowsView,
  PermissionKey.WorkflowsAssign,
]);

const VIEWER_TRUE: ReadonlySet<PermissionKey> = new Set([
  PermissionKey.CommentsWrite,
  PermissionKey.TimeViewOthers,
  PermissionKey.TasksViewAll,
  PermissionKey.WorkflowsView,
]);

export function defaultEnabled(role: WorkspaceRole, key: PermissionKey): boolean {
  if (role === WorkspaceRole.Owner || role === WorkspaceRole.Admin) return true;
  if (role === WorkspaceRole.Member) return MEMBER_TRUE.has(key);
  if (role === WorkspaceRole.Viewer) return VIEWER_TRUE.has(key);
  return false;
}

export const STORED_ROLES: ReadonlyArray<WorkspaceRole> = [
  WorkspaceRole.Admin,
  WorkspaceRole.Member,
  WorkspaceRole.Viewer,
];

export function buildDefaultRows(workspaceId: number): Array<{
  workspaceId: number;
  role: WorkspaceRole;
  permissionKey: PermissionKey;
  enabled: boolean;
}> {
  const rows: Array<{
    workspaceId: number;
    role: WorkspaceRole;
    permissionKey: PermissionKey;
    enabled: boolean;
  }> = [];
  for (const role of STORED_ROLES) {
    for (const key of ALL_PERMISSION_KEYS) {
      rows.push({ workspaceId, role, permissionKey: key, enabled: defaultEnabled(role, key) });
    }
  }
  return rows;
}
