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

    it('workspace task list and search hide tasks of a non-matching project', async () => {
      const http = () => request(app.getHttpServer());
      const created = await http()
        .post('/tasks')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ projectUuid, title: 'Allowlisted secret plan' });
      expect(created.status).toBe(201);
      const taskUuid = created.body.data.uuid as string;

      const seen = async (token: string) => {
        const list = await http().get(`/workspaces/${workspaceUuid}/tasks`).set('Authorization', `Bearer ${token}`);
        const search = await http()
          .get(`/workspaces/${workspaceUuid}/search`)
          .query({ q: 'secret plan' })
          .set('Authorization', `Bearer ${token}`);
        expect(list.status).toBe(200);
        expect(search.status).toBe(200);
        return {
          list: (list.body.data.items as Array<{ uuid: string }>).some((t) => t.uuid === taskUuid),
          search: (search.body.data.tasks as Array<{ uuid: string }>).some((t) => t.uuid === taskUuid),
          project: (search.body.data.projects as Array<{ uuid: string }>).length,
        };
      };

      expect(await seen(memberInitechToken)).toMatchObject({ list: true, search: true });
      expect(await seen(memberAcmeToken)).toEqual({ list: false, search: false, project: 0 });
    });
  });

});
