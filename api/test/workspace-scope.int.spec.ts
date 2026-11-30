/**
 * PR1 — workspace isolation. Asserts a user who belongs to workspace A cannot
 * read or modify resources in workspace B.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

describe('Workspace isolation (PR1)', () => {
  let app: INestApplication;
  let tokenA: string;
  let tokenB: string;
  let workspaceA: { uuid: string };
  let workspaceB: { uuid: string };
  let projectB: { uuid: string };

  beforeAll(async () => {
    app = await createTestApp();

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const projects = app.get(ProjectsService);
    const spaces = app.get(SpacesService);

    const userA = await users.create({
      email: 'alice@isolation.test',
      firstName: 'Alice',
      lastName: 'A',
    });
    const userB = await users.create({
      email: 'bob@isolation.test',
      firstName: 'Bob',
      lastName: 'B',
    });

    workspaceA = await workspaces.create({
      ownerUuid: userA.uuid,
      name: 'Workspace A',
    } as Parameters<WorkspacesService['create']>[0]);

    workspaceB = await workspaces.create({
      ownerUuid: userB.uuid,
      name: 'Workspace B',
    } as Parameters<WorkspacesService['create']>[0]);

    // Grab the default Space auto-created by WorkspacesService.create
    const spacesB = await spaces.listForWorkspace(workspaceB.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<SpacesService['listForWorkspace']>[1]);

    projectB = await projects.create({
      workspaceUuid: workspaceB.uuid,
      spaceUuid: spacesB.items[0].uuid,
      name: 'Project in B',
      key: 'PRB',
    } as Parameters<ProjectsService['create']>[0]);

    tokenA = (await mintTestToken(app, 'alice@isolation.test')).token;
    tokenB = (await mintTestToken(app, 'bob@isolation.test')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated requests', async () => {
    const res = await request(app.getHttpServer()).get(`/workspaces/${workspaceA.uuid}`);
    expect(res.status).toBe(401);
  });

  it('allows workspace A owner to read workspace A', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceA.uuid}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body?.data?.uuid).toBe(workspaceA.uuid);
  });

  it('forbids workspace A owner from reading workspace B (403)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceB.uuid}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(403);
  });

  it('forbids workspace A owner from patching workspace B (403)', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/workspaces/${workspaceB.uuid}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Hacked' });
    expect(res.status).toBe(403);
  });

  it('forbids workspace A owner from reading project in workspace B (403)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/projects/${projectB.uuid}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(403);
  });

  it('case-changed or percent-encoded task paths still enforce membership (403)', async () => {
    const created = await request(app.getHttpServer())
      .post('/tasks')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ projectUuid: projectB.uuid, title: 'Only for B' });
    expect(created.status).toBe(201);
    const uuid = created.body.data.uuid as string;
    const encoded = `%${uuid.charCodeAt(0).toString(16)}${uuid.slice(1)}`;

    for (const path of [`/tasks/${uuid}`, `/TASKS/${uuid}`, `/Tasks/${encoded}`]) {
      const read = await request(app.getHttpServer()).get(path).set('Authorization', `Bearer ${tokenA}`);
      expect({ path, status: read.status }).toEqual({ path, status: 403 });
    }
    const patch = await request(app.getHttpServer())
      .patch(`/TASKS/${uuid}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Hacked' });
    expect(patch.status).toBe(403);
  });

  it('allows workspace B owner to read their own workspace', async () => {
    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceB.uuid}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(200);
  });

  it('GET /workspaces only lists workspaces the caller belongs to', async () => {
    const res = await request(app.getHttpServer())
      .get('/workspaces')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    const items: Array<{ uuid: string }> = res.body?.data?.items ?? [];
    const uuids = items.map((x) => x.uuid);
    expect(uuids).toContain(workspaceA.uuid);
    expect(uuids).not.toContain(workspaceB.uuid);
  });

  it('Owner-only delete: a MEMBER cannot delete a workspace they did not create', async () => {
    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const memberUser = await users.create({
      email: 'cathy@isolation.test',
      firstName: 'Cathy',
      lastName: 'C',
    });
    await workspaces.addMember(workspaceA.uuid, {
      userUuid: memberUser.uuid,
      role: WorkspaceRole.Member,
    } as Parameters<WorkspacesService['addMember']>[1]);
    const memberToken = (await mintTestToken(app, 'cathy@isolation.test')).token;

    const res = await request(app.getHttpServer())
      .delete(`/workspaces/${workspaceA.uuid}`)
      .set('Authorization', `Bearer ${memberToken}`);
    expect(res.status).toBe(403);
  });
});
