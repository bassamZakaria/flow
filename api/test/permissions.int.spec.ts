import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { AuthService } from '@/apps/auth/auth.service';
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

  it('Viewer defaults: only comments.write, time.viewOthers, tasks.viewAll, workflows.view', async () => {
    const matrix = await permissions.getMatrix(workspaceUuid);
    const viewerTrue = matrix
      .filter(r => r.role === WorkspaceRole.Viewer && r.enabled)
      .map(r => r.permissionKey)
      .sort();
    expect(viewerTrue).toEqual(
      [PermissionKey.CommentsWrite, PermissionKey.TimeViewOthers, PermissionKey.TasksViewAll, PermissionKey.WorkflowsView].sort(),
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

describe('HTTP enforcement', () => {
  let app: INestApplication;
  let permissions: PermissionsService;
  let adminToken: string;
  let memberToken: string;
  let workspaceUuid: string;
  let projectUuid: string;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: true });
    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const projects = app.get(ProjectsService);
    const spaces = app.get(SpacesService);
    const auth = app.get(AuthService);
    permissions = app.get(PermissionsService);

    const adminUser = await users.create({
      email: 'pm-http-admin@test',
      firstName: 'Admin',
      lastName: 'U',
    });
    const memberUser = await users.create({
      email: 'pm-http-member@test',
      firstName: 'Member',
      lastName: 'U',
    });

    const ws = await workspaces.create({
      ownerUuid: adminUser.uuid,
      name: 'PM HTTP WS',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    await workspaces.addMember(ws.uuid, {
      userUuid: memberUser.uuid,
      role: WorkspaceRole.Member,
    });

    const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<SpacesService['listForWorkspace']>[1]);
    const project = await projects.create({
      workspaceUuid: ws.uuid,
      spaceUuid: wsSpaces.items[0].uuid,
      name: 'PM HTTP Project',
      key: 'PMH',
    } as Parameters<ProjectsService['create']>[0]);
    projectUuid = project.uuid;

    adminToken = (await auth.loginByEmail('pm-http-admin@test')).token;
    memberToken = (await auth.loginByEmail('pm-http-member@test')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Member can create a task (default TasksCreate=true)', async () => {
    const res = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ projectUuid, title: 'Member task' });
    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.uuid).toBeDefined();
  });

  it('Member cannot delete a task when TasksDelete is disabled for Member', async () => {
    // Create a task as admin so we have something to delete
    const createRes = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ projectUuid, title: 'Admin task to delete' });
    expect(createRes.status).toBeLessThan(400);
    const taskUuid = createRes.body?.data?.uuid as string;
    expect(taskUuid).toBeDefined();

    // Flip TasksDelete off for Member
    await permissions.updateMatrix(workspaceUuid, [
      { role: WorkspaceRole.Member, permissionKey: PermissionKey.TasksDelete, enabled: false },
    ]);

    const memberRes = await request(app.getHttpServer())
      .delete(`/tasks/${taskUuid}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(memberRes.status).toBe(403);

    const adminRes = await request(app.getHttpServer())
      .delete(`/tasks/${taskUuid}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect([200, 204]).toContain(adminRes.status);
  });
});
