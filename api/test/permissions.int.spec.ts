import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { PermissionKey, ALL_PERMISSION_KEYS } from '@/common/enums/permission.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';

describe('Permissions matrix', () => {
  let app: INestApplication;
  let workspaceUuid: string;
  let permissions: PermissionsService;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: true });
    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    permissions = app.get(PermissionsService);

    const u = await users.create({ email: 'pm-owner@test', firstName: 'P', lastName: 'M' });
    const ws = await workspaces.create({ ownerUuid: u.uuid, name: 'PM WS' } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;
  });

  afterAll(async () => { await app.close(); });

  it('seeds the full matrix for a new workspace', async () => {
    const matrix = await permissions.getMatrix(workspaceUuid);
    const keysByRole: Record<string, Set<string>> = {};
    for (const row of matrix) {
      (keysByRole[row.role] ??= new Set()).add(row.permissionKey);
    }
    for (const role of [WorkspaceRole.Admin, WorkspaceRole.Member, WorkspaceRole.Viewer]) {
      expect(keysByRole[role]?.size).toBe(ALL_PERMISSION_KEYS.length);
    }
  });

  it('Admin defaults: all true', async () => {
    const matrix = await permissions.getMatrix(workspaceUuid);
    const adminRows = matrix.filter(r => r.role === WorkspaceRole.Admin);
    for (const row of adminRows) {
      expect(row.enabled).toBe(true);
    }
  });

  it('Viewer defaults: only comments.write, time.viewOthers, tasks.viewAll', async () => {
    const matrix = await permissions.getMatrix(workspaceUuid);
    const viewerTrue = matrix
      .filter(r => r.role === WorkspaceRole.Viewer && r.enabled)
      .map(r => r.permissionKey)
      .sort();
    expect(viewerTrue).toEqual(
      [PermissionKey.CommentsWrite, PermissionKey.TimeViewOthers, PermissionKey.TasksViewAll].sort(),
    );
  });

  it('can() returns true for Owner regardless of matrix', async () => {
    const allowed = await permissions.can(workspaceUuid, WorkspaceRole.Owner, PermissionKey.TasksDelete);
    expect(allowed).toBe(true);
  });

  it('can() returns true for Viewer on comments.write (default on)', async () => {
    expect(await permissions.can(workspaceUuid, WorkspaceRole.Viewer, PermissionKey.CommentsWrite)).toBe(true);
  });

  it('can() returns false for Viewer on tasks.delete (default off)', async () => {
    expect(await permissions.can(workspaceUuid, WorkspaceRole.Viewer, PermissionKey.TasksDelete)).toBe(false);
  });

  it('updateMatrix flips a permission', async () => {
    await permissions.updateMatrix(workspaceUuid, [
      { role: WorkspaceRole.Member, permissionKey: PermissionKey.TasksDelete, enabled: false },
    ]);
    expect(await permissions.can(workspaceUuid, WorkspaceRole.Member, PermissionKey.TasksDelete)).toBe(false);
  });
});
