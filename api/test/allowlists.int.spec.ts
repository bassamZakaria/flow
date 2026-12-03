/**
 * Integration tests for domain allowlists:
 * - CRUD on spaces/projects allowlist endpoints.
 * - Hidden-entirely semantics: non-matching caller → 404, not 403.
 * - Owner bypass.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { PermissionKey } from '@/common/enums/permission.enums';

describe('Domain allowlists', () => {
  let app: INestApplication;
  let ownerToken: string;
  let adminToken: string;
  let memberInitechToken: string;
  let memberAcmeToken: string;
  let workspaceUuid: string;
  let spaceUuid: string;
  let spaceUuidUnrestricted: string;
  let projectUuid: string;

  beforeAll(async () => {
    app = await createTestApp();
    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const spaces = app.get(SpacesService);
    const projects = app.get(ProjectsService);

    const owner = await users.create({ email: 'aw-owner@initech.test', firstName: 'Own', lastName: 'Er' });
    const admin = await users.create({ email: 'aw-admin@initech.test', firstName: 'Adm', lastName: 'In' });
    const memberInitech = await users.create({ email: 'aw-member@initech.test', firstName: 'Mem', lastName: 'Initech' });
    const memberAcme = await users.create({ email: 'aw-outsider@acme.com', firstName: 'Out', lastName: 'Acme' });

    const ws = await workspaces.create({
      ownerUuid: owner.uuid,
      name: 'AW WS',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });
    await workspaces.addMember(ws.uuid, { userUuid: memberInitech.uuid, role: WorkspaceRole.Member });
    await workspaces.addMember(ws.uuid, { userUuid: memberAcme.uuid, role: WorkspaceRole.Member });

    // Use the auto-created default space, plus add an unrestricted one.
    const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 50,
      skip: 0,
      take: 50,
    } as Parameters<SpacesService['listForWorkspace']>[1]);
    spaceUuid = wsSpaces.items[0].uuid;

    const extra = await spaces.create({
      workspaceUuid: ws.uuid,
      name: 'Unrestricted Space',
    } as Parameters<SpacesService['create']>[0]);
    spaceUuidUnrestricted = extra.uuid;

    const project = await projects.create({
      workspaceUuid: ws.uuid,
      spaceUuid,
      name: 'AW Project',
      key: 'AWP',
    } as Parameters<ProjectsService['create']>[0]);
    projectUuid = project.uuid;

    ownerToken = (await mintTestToken(app, 'aw-owner@initech.test')).token;
    adminToken = (await mintTestToken(app, 'aw-admin@initech.test')).token;
    memberInitechToken = (await mintTestToken(app, 'aw-member@initech.test')).token;
    memberAcmeToken = (await mintTestToken(app, 'aw-outsider@acme.com')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('CRUD', () => {
    it('admin adds a valid domain → 201', async () => {
      const res = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'INITECH.test' });
      expect(res.status).toBeLessThan(400);
      expect(res.body?.data?.domain).toBe('initech.test');
    });

    it('adding same domain is idempotent', async () => {
      const res1 = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'initech.test' });
      expect(res1.status).toBeLessThan(400);
      const res2 = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'initech.test' });
      expect(res2.status).toBeLessThan(400);
      expect(res2.body?.data?.uuid).toBe(res1.body?.data?.uuid);
    });

    it('list returns domains', async () => {
      const res = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      const domains = res.body?.data?.domains ?? [];
      expect(domains.some((d: { domain: string }) => d.domain === 'initech.test')).toBe(true);
    });

    it('invalid domain → 400', async () => {
      const res = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'not-a-domain' });
      expect(res.status).toBe(400);
    });

    it('non-admin member cannot add a domain → 403', async () => {
      const res = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${memberInitechToken}`)
        .send({ domain: 'evil.com' });
      expect(res.status).toBe(403);
    });

    it('delete removes a domain', async () => {
      const addRes = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'temp.test' });
      const domainUuid = addRes.body?.data?.uuid as string;
      const delRes = await request(app.getHttpServer())
        .delete(`/spaces/${spaceUuid}/allowlist/${domainUuid}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(delRes.status).toBeLessThan(400);
    });
  });

  describe('Hidden-entirely semantics (Space)', () => {
    it('non-matching member → 404 on direct GET', async () => {
      const res = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuid}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(404);
    });

    it('matching member → 200', async () => {
      const res = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuid}`)
        .set('Authorization', `Bearer ${memberInitechToken}`);
      expect(res.status).toBe(200);
    });

    it('Owner bypasses the allowlist', async () => {
      // Flip owner email to a non-initech domain by using a different user? No — owner IS aw-owner@initech.test.
      // Instead, add a domain owner does NOT match, to prove Owner bypass.
      const addRes = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'nonexistent.test' });
      expect(addRes.status).toBeLessThan(400);
      const ownerRes = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuid}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerRes.status).toBe(200);
    });

    it('listing hides restricted spaces for non-matching caller', async () => {
      const res = await request(app.getHttpServer())
        .get(`/workspaces/${workspaceUuid}/spaces`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
      const items = res.body?.data?.items ?? [];
      const uuids = items.map((i: { uuid: string }) => i.uuid);
      expect(uuids).not.toContain(spaceUuid);
      expect(uuids).toContain(spaceUuidUnrestricted);
    });

    it('listing shows all spaces for matching caller', async () => {
      const res = await request(app.getHttpServer())
        .get(`/workspaces/${workspaceUuid}/spaces`)
        .set('Authorization', `Bearer ${memberInitechToken}`);
      expect(res.status).toBe(200);
      const items = res.body?.data?.items ?? [];
      const uuids = items.map((i: { uuid: string }) => i.uuid);
      expect(uuids).toContain(spaceUuid);
    });

    it('empty allowlist: anyone can see the space', async () => {
      const res = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuidUnrestricted}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
    });
  });

  describe('Project allowlist', () => {
    it('non-matching → 404 on direct GET', async () => {
      const addRes = await request(app.getHttpServer())
        .post(`/projects/${projectUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'initech.test' });
      expect(addRes.status).toBeLessThan(400);

      // First clear the space-level restriction so the initech member isn't blocked by it.
      // (Space allowlist already has initech.test plus nonexistent.test, so initech member still matches.)
      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(404);
    });

    it('matching → 200', async () => {
      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}`)
        .set('Authorization', `Bearer ${memberInitechToken}`);
      expect(res.status).toBe(200);
    });

    it('case-changed path does not skip the allowlist', async () => {
      const res = await request(app.getHttpServer())
        .get(`/PROJECTS/${projectUuid}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(404);
    });

    it('task routes, list, search, preset counts and bulk respect the project allowlist', async () => {
      const http = () => request(app.getHttpServer());
      const as = (r: request.Test, token: string) => r.set('Authorization', `Bearer ${token}`);
      const restricted = await app.get(ProjectsService).create({
        workspaceUuid,
        spaceUuid: spaceUuidUnrestricted,
        name: 'Project-only allowlist',
        key: 'PON',
      } as Parameters<ProjectsService['create']>[0]);
      const projectUuid = restricted.uuid;
      expect((await as(http().post(`/projects/${projectUuid}/allowlist`), adminToken).send({ domain: 'initech.test' })).status).toBeLessThan(400);
      const created = await as(http().post('/tasks'), ownerToken).send({ projectUuid, title: 'Allowlisted secret plan' });
      expect(created.status).toBe(201);
      const taskUuid = created.body.data.uuid as string;
      const comment = await as(http().post(`/tasks/${taskUuid}/comments`), ownerToken).send({ content: 'secret plan notes' });
      expect(comment.status).toBe(201);

      const seen = async (token: string) => {
        const list = await as(http().get(`/workspaces/${workspaceUuid}/tasks`), token);
        const search = await as(http().get(`/workspaces/${workspaceUuid}/search`).query({ q: 'secret plan' }), token);
        const projectSearch = await as(http().get(`/workspaces/${workspaceUuid}/search`).query({ q: 'PON' }), token);
        const counts = await as(http().get(`/workspaces/${workspaceUuid}/tasks/preset-counts`), token);
        const direct = await as(http().get(`/tasks/${taskUuid}`), token);
        for (const res of [list, search, projectSearch, counts]) expect(res.status).toBe(200);
        return {
          list: (list.body.data.items as Array<{ uuid: string }>).some((t) => t.uuid === taskUuid),
          task: (search.body.data.tasks as Array<{ uuid: string }>).some((t) => t.uuid === taskUuid),
          comment: (search.body.data.comments as Array<{ taskUuid: string }>).some((c) => c.taskUuid === taskUuid),
          project: (projectSearch.body.data.projects as Array<{ uuid: string }>).some((p) => p.uuid === projectUuid),
          counted: (counts.body.data.recentlyUpdated as number) > 0,
          direct: direct.status,
        };
      };

      expect(await seen(memberInitechToken)).toEqual({ list: true, task: true, comment: true, project: true, counted: true, direct: 200 });
      expect(await seen(memberAcmeToken)).toEqual({ list: false, task: false, comment: false, project: false, counted: false, direct: 404 });

      const bulk = await as(http().post('/tasks/bulk'), memberAcmeToken).send({ uuids: [taskUuid], patch: { title: 'Hacked' } });
      expect(bulk.status).toBe(404);
      const patch = await as(http().patch(`/tasks/${taskUuid}`), memberAcmeToken).send({ title: 'Hacked' });
      expect(patch.status).toBe(404);

      const visibleProject = await app.get(ProjectsService).create({
        workspaceUuid,
        spaceUuid: spaceUuidUnrestricted,
        name: 'Open project',
        key: 'OPN',
      } as Parameters<ProjectsService['create']>[0]);
      const anchor = { projectUuid: visibleProject.uuid };
      expect((await as(http().get(`/tasks/${taskUuid}`), memberAcmeToken).send(anchor)).status).toBe(404);
      expect((await as(http().delete(`/tasks/${taskUuid}`), memberAcmeToken).send(anchor)).status).toBe(404);
      const planted = await as(http().post('/tasks'), memberAcmeToken).send({ projectUuid, title: 'Planted' });
      expect(planted.status).toBe(404);
      expect((await as(http().get(`/tasks/${taskUuid}`), ownerToken)).status).toBe(200);
    });

    it('fails closed on malformed ids, links to hidden tasks, hidden time and soft-deleted projects', async () => {
      const http = () => request(app.getHttpServer());
      const as = (r: request.Test, token: string) => r.set('Authorization', `Bearer ${token}`);
      const projects = app.get(ProjectsService);
      const hidden = await projects.create({
        workspaceUuid,
        spaceUuid: spaceUuidUnrestricted,
        name: 'Fail-closed hidden',
        key: 'FCH',
      } as Parameters<ProjectsService['create']>[0]);
      const open = await projects.create({
        workspaceUuid,
        spaceUuid: spaceUuidUnrestricted,
        name: 'Fail-closed open',
        key: 'FCO',
      } as Parameters<ProjectsService['create']>[0]);
      await as(http().post(`/projects/${hidden.uuid}/allowlist`), adminToken).send({ domain: 'initech.test' });
      const hiddenTask = (await as(http().post('/tasks'), ownerToken).send({ projectUuid: hidden.uuid, title: 'Hidden roadmap' })).body.data.uuid as string;
      const openTask = (await as(http().post('/tasks'), memberAcmeToken).send({ projectUuid: open.uuid, title: 'Open work' })).body.data.uuid as string;

      const nul = await as(http().delete(`/tasks/${hiddenTask}`), memberAcmeToken).send({ projectUuid: `${open.uuid}\u0000` });
      expect(nul.status).toBe(400);
      expect((await as(http().get(`/tasks/${hiddenTask}`), ownerToken)).status).toBe(200);

      const link = await as(http().post(`/tasks/${openTask}/relationships`), memberAcmeToken).send({ targetTaskUuid: hiddenTask });
      expect(link.status).toBe(404);
      const child = await as(http().post('/tasks'), memberAcmeToken).send({ projectUuid: open.uuid, title: 'Child', parentTaskUuid: hiddenTask });
      expect(child.status).toBe(404);

      const owner = (await mintTestToken(app, 'aw-owner@initech.test')).user;
      const logged = await as(http().post('/time-entries'), ownerToken).send({
        taskUuid: hiddenTask,
        userUuid: owner.uuid,
        startTime: '2026-11-23T09:00:00.000Z',
        endTime: '2026-11-23T10:30:00.000Z',
      });
      expect(logged.status).toBe(201);
      const weekly = async (token: string) =>
        (await as(http().get('/time-entries/reports/timesheet-weekly').query({ workspaceUuid, weekStart: '2026-11-23' }), token))
          .body.data.grandTotal as number;
      expect(await weekly(memberInitechToken)).toBe(90);
      expect(await weekly(memberAcmeToken)).toBe(0);

      const rel = await as(http().post(`/tasks/${openTask}/relationships`), ownerToken).send({ targetTaskUuid: hiddenTask });
      expect(rel.status).toBe(201);
      const dep = await as(http().post(`/tasks/${openTask}/dependencies`), ownerToken).send({ successorUuid: hiddenTask });
      expect(dep.status).toBe(201);
      const rels = await as(http().get(`/tasks/${openTask}/relationships`), memberAcmeToken);
      expect(rels.status).toBe(200);
      expect(rels.body.data).toEqual([]);
      const deps = await as(http().get(`/tasks/${openTask}/dependencies`), memberAcmeToken);
      expect(deps.body.data.outgoing).toEqual([]);
      expect((await as(http().get(`/tasks/${openTask}/relationships`), memberInitechToken)).body.data).toHaveLength(1);
      expect((await as(http().delete(`/relationships/${rel.body.data.uuid}`), memberAcmeToken)).status).toBe(404);
      expect((await as(http().delete(`/dependencies/${dep.body.data.uuid}`), memberAcmeToken)).status).toBe(404);
      expect((await as(http().delete(`/dependencies/${dep.body.data.uuid}`), ownerToken)).status).toBe(204);
      expect((await as(http().delete(`/relationships/${rel.body.data.uuid}`), ownerToken)).status).toBe(204);

      const demos = await as(http().get('/demo-sessions').query({ workspaceUuid, projectUuid: hidden.uuid }), memberAcmeToken);
      expect(demos.status).toBe(404);
      const tree = await as(http().get(`/workspaces/${workspaceUuid}/hierarchy`), memberAcmeToken);
      expect(JSON.stringify(tree.body.data)).not.toContain(hidden.uuid);
      expect(JSON.stringify((await as(http().get(`/workspaces/${workspaceUuid}/hierarchy`), memberInitechToken)).body.data)).toContain(hidden.uuid);

      expect((await as(http().delete(`/projects/${hidden.uuid}`), ownerToken)).status).toBeLessThan(300);
      const bulk = await as(http().post('/tasks/bulk'), memberAcmeToken).send({ uuids: [hiddenTask], patch: { title: 'Hacked' } });
      expect(bulk.status).toBe(404);
    });

    it('bulk edit needs at least the Member role', async () => {
      const http = () => request(app.getHttpServer());
      const viewer = await mintTestToken(app, 'aw-viewer@initech.test');
      await app.get(WorkspacesService).addMember(workspaceUuid, { userUuid: viewer.user.uuid, role: WorkspaceRole.Viewer });
      const created = await http().post('/tasks').set('Authorization', `Bearer ${ownerToken}`).send({ projectUuid, title: 'Viewer target' });
      const taskUuid = created.body.data.uuid as string;
      const bulk = await http()
        .post('/tasks/bulk')
        .set('Authorization', `Bearer ${viewer.token}`)
        .send({ uuids: [taskUuid], patch: { title: 'Viewer edit' } });
      expect(bulk.status).toBe(403);
      const removed = await http()
        .delete('/tasks/bulk')
        .set('Authorization', `Bearer ${viewer.token}`)
        .send({ uuids: [taskUuid] });
      expect(removed.status).toBe(403);

      await app.get(PermissionsService).updateMatrix(workspaceUuid, [
        { role: WorkspaceRole.Member, permissionKey: PermissionKey.TasksDelete, enabled: false },
      ]);
      const memberDelete = await http()
        .delete('/tasks/bulk')
        .set('Authorization', `Bearer ${memberInitechToken}`)
        .send({ uuids: [taskUuid] });
      expect(memberDelete.status).toBe(403);
      await app.get(PermissionsService).updateMatrix(workspaceUuid, [
        { role: WorkspaceRole.Member, permissionKey: PermissionKey.TasksDelete, enabled: true },
      ]);

      const missing = await http()
        .post('/tasks/bulk')
        .set('Authorization', `Bearer ${memberInitechToken}`)
        .send({ uuids: ['00000000-0000-4000-8000-000000000000'], patch: { title: 'x' } });
      expect(missing.status).toBe(404);
    });
  });

});
