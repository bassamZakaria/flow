/**
 * Integration tests for the audit log:
 * - Login emits auth.login.
 * - Permission updates, invitations, allowlists, task lifecycle all emit audit rows.
 * - GET /workspaces/:uuid/audit-log: pagination, filters, RBAC.
 * - Audit-write failure does not break the user-facing request.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { AuthService } from '@/apps/auth/auth.service';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { InvitationsService } from '@/apps/invitations/invitations.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditLog } from '@/data-service/entities/audit/audit-log.entity';
import { WorkspaceRole, TaskOverallStatus } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { InvitationMode } from '@/apps/invitations/invitation-status.enum';

describe('Audit log', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let auth: AuthService;
  let permissions: PermissionsService;
  let invitations: InvitationsService;
  let projects: ProjectsService;
  let spaces: SpacesService;
  let audit: AuditService;
  let auditRepo: Repository<AuditLog>;

  let adminToken: string;
  let viewerToken: string;
  let adminUuid: string;
  let workspaceUuid: string;
  let spaceUuid: string;
  let projectUuid: string;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: true });
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    auth = app.get(AuthService);
    permissions = app.get(PermissionsService);
    invitations = app.get(InvitationsService);
    projects = app.get(ProjectsService);
    spaces = app.get(SpacesService);
    audit = app.get(AuditService);
    auditRepo = app.get<Repository<AuditLog>>(getRepositoryToken(AuditLog));

    const admin = await users.create({ email: 'audit-admin@test', firstName: 'Audit', lastName: 'Admin' });
    adminUuid = admin.uuid;
    const viewer = await users.create({ email: 'audit-viewer@test', firstName: 'Audit', lastName: 'Viewer' });

    const ws = await workspaces.create({
      ownerUuid: admin.uuid,
      name: 'Audit WS',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    // Add a separate Admin to test admin-token login (owner bypasses checks anyway, so pivot to admin user for clarity)
    // But our owner here is admin@test — that's fine; owners pass MinRole(Admin).
    await workspaces.addMember(ws.uuid, { userUuid: viewer.uuid, role: WorkspaceRole.Viewer });

    const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 50,
      skip: 0,
      take: 50,
    } as Parameters<SpacesService['listForWorkspace']>[1]);
    spaceUuid = wsSpaces.items[0].uuid;
    const project = await projects.create({
      workspaceUuid: ws.uuid,
      spaceUuid,
      name: 'Audit Project',
      key: 'AUD',
    } as Parameters<ProjectsService['create']>[0]);
    projectUuid = project.uuid;

    adminToken = (await auth.loginByEmail('audit-admin@test')).token;
    viewerToken = (await auth.loginByEmail('audit-viewer@test')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  // ---------------------------------------------------------------------------

  it('login emits auth.login with actor = user.uuid', async () => {
    const before = await auditRepo.count();
    const result = await auth.loginByEmail('audit-admin@test');
    expect(result.token).toBeTruthy();

    const rows = await auditRepo.find({
      where: { action: AuditAction.AuthLogin, actorUserUuid: adminUuid },
      order: { id: 'DESC' },
      take: 5,
    });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0].actorUserUuid).toBe(adminUuid);
    // ipAddress may be null in non-HTTP tests — that's expected.

    expect(await auditRepo.count()).toBeGreaterThanOrEqual(before + 1);
  });

  it('admin toggles permission via service → permission.updated row', async () => {
    await permissions.updateMatrix(workspaceUuid, [
      { role: WorkspaceRole.Member, permissionKey: PermissionKey.TasksEdit, enabled: false },
    ]);
    const rows = await auditRepo.find({
      where: { action: AuditAction.PermissionUpdated, workspaceUuid },
      order: { id: 'DESC' },
      take: 5,
    });
    expect(rows.length).toBeGreaterThan(0);
    const meta = rows[0].metadata ? JSON.parse(rows[0].metadata) : null;
    expect(meta?.updates).toBeDefined();
  });

  it('admin creates EmailLink invitation → invitation.sent', async () => {
    const before = await auditRepo.count({ where: { action: AuditAction.InvitationSent, workspaceUuid } });
    const r = await invitations.create(workspaceUuid, 0, ['emaillink@external.test']);
    expect(r[0].status).toBe('created');
    const after = await auditRepo.count({ where: { action: AuditAction.InvitationSent, workspaceUuid } });
    expect(after).toBe(before + 1);
  });

  it('admin creates PreRegister invitation → invitation.preRegistered', async () => {
    const before = await auditRepo.count({
      where: { action: AuditAction.InvitationPreRegistered, workspaceUuid },
    });
    const r = await invitations.create(workspaceUuid, 0, ['prereg@external.test'], WorkspaceRole.Viewer, InvitationMode.PreRegister);
    expect(r[0].status).toBe('created');
    const after = await auditRepo.count({
      where: { action: AuditAction.InvitationPreRegistered, workspaceUuid },
    });
    expect(after).toBe(before + 1);
  });

  it('accepting an invitation emits invitation.accepted + member.added', async () => {
    const email = 'accept-me@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    expect(r[0].status).toBe('created');
    await users.create({ email, firstName: 'Acc', lastName: 'Ept' });

    // Auto-accept on login is the simplest path.
    await auth.loginByEmail(email);

    const inviteUuid = r[0].invitation!.uuid;
    const acceptedRows = await auditRepo.find({
      where: { action: AuditAction.InvitationAccepted, resourceUuid: inviteUuid },
    });
    expect(acceptedRows.length).toBe(1);

    const memberAddedRows = await auditRepo.find({
      where: { action: AuditAction.MemberAdded, workspaceUuid },
      order: { id: 'DESC' },
      take: 5,
    });
    expect(memberAddedRows.length).toBeGreaterThan(0);
  });

  it('admin adds allowlist domain → allowlist.added with metadata', async () => {
    const before = await auditRepo.count({ where: { action: AuditAction.AllowlistAdded } });
    const res = await request(app.getHttpServer())
      .post(`/spaces/${spaceUuid}/allowlist`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ domain: 'audit-test.com' });
    expect(res.status).toBeLessThan(400);
    const after = await auditRepo.count({ where: { action: AuditAction.AllowlistAdded } });
    expect(after).toBe(before + 1);

    const rows = await auditRepo.find({
      where: { action: AuditAction.AllowlistAdded },
      order: { id: 'DESC' },
      take: 1,
    });
    const meta = rows[0].metadata ? JSON.parse(rows[0].metadata) : null;
    expect(meta?.domain).toBe('audit-test.com');
    expect(rows[0].resourceType).toBeTruthy();
    expect(rows[0].resourceUuid).toBe(spaceUuid);
  });

  it('task create → task.created; status update → task.updated + task.statusChanged; delete → task.deleted', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ projectUuid, title: 'Audit task' });
    expect(createRes.status).toBeLessThan(400);
    const taskUuid = createRes.body?.data?.uuid as string;
    expect(taskUuid).toBeDefined();

    const createdRows = await auditRepo.find({
      where: { action: AuditAction.TaskCreated, resourceUuid: taskUuid },
    });
    expect(createdRows.length).toBe(1);

    const updateRes = await request(app.getHttpServer())
      .patch(`/tasks/${taskUuid}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ overallStatus: TaskOverallStatus.Active });
    expect(updateRes.status).toBeLessThan(400);
    const updatedRows = await auditRepo.find({
      where: { action: AuditAction.TaskUpdated, resourceUuid: taskUuid },
    });
    expect(updatedRows.length).toBeGreaterThanOrEqual(1);
    const statusRows = await auditRepo.find({
      where: { action: AuditAction.TaskStatusChanged, resourceUuid: taskUuid },
    });
    expect(statusRows.length).toBe(1);
    const meta = statusRows[0].metadata ? JSON.parse(statusRows[0].metadata) : null;
    expect(meta?.oldStatus).toBe(TaskOverallStatus.Todo);
    expect(meta?.newStatus).toBe(TaskOverallStatus.Active);

    const delRes = await request(app.getHttpServer())
      .delete(`/tasks/${taskUuid}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBeLessThan(400);
    const deletedRows = await auditRepo.find({
      where: { action: AuditAction.TaskDeleted, resourceUuid: taskUuid },
    });
    expect(deletedRows.length).toBe(1);
  });

  // ---------------------------------------------------------------------------
  // Querying (controller)
  // ---------------------------------------------------------------------------

  it('GET /workspaces/:uuid/audit-log as Admin → 200 with paginated items', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const data = res.body?.data;
    expect(data).toBeDefined();
    expect(Array.isArray(data.items)).toBe(true);
    expect(typeof data.total).toBe('number');
    expect(data.page).toBe(1);
    expect(data.pageSize).toBe(25);
  });

  it('filter by action=permission.updated returns only those', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log?action=${AuditAction.PermissionUpdated}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const items = res.body?.data?.items ?? [];
    expect(items.length).toBeGreaterThan(0);
    for (const it of items) {
      expect(it.action).toBe(AuditAction.PermissionUpdated);
    }
  });

  it('filter by actor returns only that actor', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log?actorUserUuid=${adminUuid}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const items = res.body?.data?.items ?? [];
    for (const it of items) {
      expect(it.actorUserUuid).toBe(adminUuid);
    }
  });

  it('filter by date range works', async () => {
    const from = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const to = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const items = res.body?.data?.items ?? [];
    expect(items.length).toBeGreaterThan(0);
  });

  it('filter by future-only date range returns no items', async () => {
    const from = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log?from=${encodeURIComponent(from)}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body?.data?.items?.length ?? 0).toBe(0);
  });

  it('GET as Viewer → 403 (SettingsView is admin-only)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/audit-log`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(res.status).toBe(403);
  });

  // ---------------------------------------------------------------------------
  // Audit write failure must not break user-facing request.
  // ---------------------------------------------------------------------------

  it('audit.repo.save failure does not break the user-facing request', async () => {
    const repo = (audit as unknown as { repo: Repository<AuditLog> }).repo;
    const spy = jest.spyOn(repo, 'save').mockRejectedValueOnce(new Error('boom'));

    const res = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ projectUuid, title: 'Resilient task' });
    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.uuid).toBeDefined();

    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
