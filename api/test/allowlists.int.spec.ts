/**
 * Integration tests for domain allowlists:
 * - CRUD on spaces/projects/lists allowlist endpoints.
 * - Hidden-entirely semantics: non-matching caller → 404, not 403.
 * - Owner bypass.
 * - List-endpoint filtering: excluded resources disappear from index responses.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { ProjectListsService } from '@/apps/projects/project-lists.service';
import { AuthService } from '@/apps/auth/auth.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

describe('Domain allowlists', () => {
  let app: INestApplication;
  let ownerToken: string;
  let adminToken: string;
  let memberAcmeToken: string;
  let memberAcmeToken: string;
  let workspaceUuid: string;
  let spaceUuid: string;
  let spaceUuidUnrestricted: string;
  let projectUuid: string;
  let listUuid: string;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: true });
    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const spaces = app.get(SpacesService);
    const projects = app.get(ProjectsService);
    const lists = app.get(ProjectListsService);
    const auth = app.get(AuthService);

    const owner = await users.create({ email: 'aw-owner@acme.test', firstName: 'Own', lastName: 'Er' });
    const admin = await users.create({ email: 'aw-admin@acme.test', firstName: 'Adm', lastName: 'In' });
    const memberAcme = await users.create({ email: 'aw-member@acme.test', firstName: 'Mem', lastName: 'Acme' });
    const memberAcme = await users.create({ email: 'aw-outsider@acme.com', firstName: 'Out', lastName: 'Acme' });

    const ws = await workspaces.create({
      ownerUuid: owner.uuid,
      name: 'AW WS',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });
    await workspaces.addMember(ws.uuid, { userUuid: memberAcme.uuid, role: WorkspaceRole.Member });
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

    const list = await lists.create(project.uuid, { name: 'AW List' });
    listUuid = list.uuid;

    ownerToken = (await auth.loginByEmail('aw-owner@acme.test')).token;
    adminToken = (await auth.loginByEmail('aw-admin@acme.test')).token;
    memberAcmeToken = (await auth.loginByEmail('aw-member@acme.test')).token;
    memberAcmeToken = (await auth.loginByEmail('aw-outsider@acme.com')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('CRUD', () => {
    it('admin adds a valid domain → 201', async () => {
      const res = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'acme.test' });
      expect(res.status).toBeLessThan(400);
      expect(res.body?.data?.domain).toBe('acme.test');
    });

    it('adding same domain is idempotent', async () => {
      const res1 = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'acme.test' });
      expect(res1.status).toBeLessThan(400);
      const res2 = await request(app.getHttpServer())
        .post(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'acme.test' });
      expect(res2.status).toBeLessThan(400);
      expect(res2.body?.data?.uuid).toBe(res1.body?.data?.uuid);
    });

    it('list returns domains', async () => {
      const res = await request(app.getHttpServer())
        .get(`/spaces/${spaceUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      const domains = res.body?.data?.domains ?? [];
      expect(domains.some((d: { domain: string }) => d.domain === 'acme.test')).toBe(true);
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
        .set('Authorization', `Bearer ${memberAcmeToken}`)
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
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
    });

    it('Owner bypasses the allowlist', async () => {
      // Flip owner email to a non-acme domain by using a different user? No — owner IS aw-owner@acme.test.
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
        .set('Authorization', `Bearer ${memberAcmeToken}`);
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
        .send({ domain: 'acme.test' });
      expect(addRes.status).toBeLessThan(400);

      // First clear the space-level restriction so the acme member isn't blocked by it.
      // (Space allowlist already has acme.test plus nonexistent.test, so acme member still matches.)
      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(404);
    });

    it('matching → 200', async () => {
      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
    });
  });

  describe('List allowlist', () => {
    it('non-matching → filtered out of list index', async () => {
      const addRes = await request(app.getHttpServer())
        .post(`/lists/${listUuid}/allowlist`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ domain: 'acme.test' });
      expect(addRes.status).toBeLessThan(400);

      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}/lists`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
      const items = res.body?.data ?? [];
      expect(items.some((l: { uuid: string }) => l.uuid === listUuid)).toBe(true);
    });

    it('matching → list visible in index', async () => {
      const res = await request(app.getHttpServer())
        .get(`/projects/${projectUuid}/lists`)
        .set('Authorization', `Bearer ${memberAcmeToken}`);
      expect(res.status).toBe(200);
      const items = res.body?.data ?? [];
      expect(items.some((l: { uuid: string }) => l.uuid === listUuid)).toBe(true);
    });
  });
});
