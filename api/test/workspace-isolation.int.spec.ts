/**
 * Workspace isolation — saved reports, saved views, demo sessions, and
 * query-param workspace refs (daily plans). Asserts a member of workspace A
 * cannot read or modify resources in workspace B through routes the
 * WorkspaceScopeGuard previously failed to resolve.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ReportsService } from '@/apps/reports/reports.service';
import { SavedViewsService } from '@/apps/saved-views/saved-views.service';
import { DailyPlannerService } from '@/apps/daily-planner/daily-planner.service';
import { DemosService } from '@/apps/demos/demos.service';
import { DemoSession } from '@/data-service/entities/demo/demo-session.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';

describe('Workspace isolation — guard coverage gaps', () => {
  let app: INestApplication;
  let tokenA: string;
  let tokenB: string;
  let tokenBoth: string;
  let aliceUuid: string;
  let workspaceA: { uuid: string };
  let workspaceB: { uuid: string };
  let projectB: { uuid: string };
  let savedReportA: { uuid: string };
  let savedReportB: { uuid: string };
  let savedViewA: { uuid: string };
  let savedViewB: { uuid: string };
  let demoSessionA: { uuid: string };
  let demoSessionB: { uuid: string };

  beforeAll(async () => {
    app = await createTestApp();

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const projects = app.get(ProjectsService);
    const spaces = app.get(SpacesService);
    const reports = app.get(ReportsService);
    const savedViews = app.get(SavedViewsService);
    const dataSource = app.get(DataSource);

    const alice = await users.create({
      email: 'alice@isolation.test',
      firstName: 'Alice',
      lastName: 'A',
    });
    aliceUuid = alice.uuid;
    const bob = await users.create({
      email: 'bob@isolation.test',
      firstName: 'Bob',
      lastName: 'B',
    });

    workspaceA = await workspaces.create({
      ownerUuid: alice.uuid,
      name: 'Workspace A',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceB = await workspaces.create({
      ownerUuid: bob.uuid,
      name: 'Workspace B',
    } as Parameters<WorkspacesService['create']>[0]);

    const makeProject = async (workspaceUuid: string, name: string, key: string) => {
      const ws = await spaces.listForWorkspace(workspaceUuid, {
        page: 1,
        pageSize: 10,
        skip: 0,
        take: 10,
      } as Parameters<SpacesService['listForWorkspace']>[1]);
      return projects.create({
        workspaceUuid,
        spaceUuid: ws.items[0].uuid,
        name,
        key,
      } as Parameters<ProjectsService['create']>[0]);
    };

    const projectA = await makeProject(workspaceA.uuid, 'Project in A', 'PRA');
    projectB = await makeProject(workspaceB.uuid, 'Project in B', 'PRB');

    const carol = await users.create({
      email: 'carol@isolation.test',
      firstName: 'Carol',
      lastName: 'C',
    });
    await workspaces.addMember(workspaceA.uuid, {
      userUuid: carol.uuid,
      role: WorkspaceRole.Member,
    });
    await workspaces.addMember(workspaceB.uuid, {
      userUuid: carol.uuid,
      role: WorkspaceRole.Member,
    });

    savedReportA = await reports.createSaved(
      workspaceA.uuid,
      { key: 'aging-wip', name: 'Aging WIP A' },
      alice.uuid,
    );
    savedReportB = await reports.createSaved(
      workspaceB.uuid,
      { key: 'aging-wip', name: 'Aging WIP B' },
      bob.uuid,
    );

    savedViewA = await savedViews.createForWorkspace(
      workspaceA.uuid,
      { name: 'View A', viewType: 'list' } as Parameters<SavedViewsService['createForWorkspace']>[1],
      alice.uuid,
    );
    savedViewB = await savedViews.createForWorkspace(
      workspaceB.uuid,
      { name: 'View B', viewType: 'list' } as Parameters<SavedViewsService['createForWorkspace']>[1],
      bob.uuid,
    );

    const sessionRepo = dataSource.getRepository(DemoSession);
    const projectAId = (await dataSource.query('SELECT id FROM project WHERE uuid = $1', [
      projectA.uuid,
    ])) as Array<{ id: number }>;
    const projectBId = (await dataSource.query('SELECT id FROM project WHERE uuid = $1', [
      projectB.uuid,
    ])) as Array<{ id: number }>;
    demoSessionA = await sessionRepo.save(
      sessionRepo.create({
        projectId: projectAId[0].id,
        title: 'Demo in A',
        heldAt: new Date(),
        totalDurationMinutes: 30,
        concludedAt: new Date(),
      }),
    );
    demoSessionB = await sessionRepo.save(
      sessionRepo.create({
        projectId: projectBId[0].id,
        title: 'Demo in B',
        heldAt: new Date(),
        totalDurationMinutes: 30,
        concludedAt: new Date(),
      }),
    );

    tokenA = (await mintTestToken(app, 'alice@isolation.test')).token;
    tokenB = (await mintTestToken(app, 'bob@isolation.test')).token;
    tokenBoth = (await mintTestToken(app, 'carol@isolation.test')).token;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('cross-workspace access is rejected (403)', () => {
    it('GET /reports/saved/:uuid across workspaces', async () => {
      const res = await request(app.getHttpServer())
        .get(`/reports/saved/${savedReportB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });

    it('PATCH /reports/saved/:uuid across workspaces', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/reports/saved/${savedReportB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Hijacked' });
      expect(res.status).toBe(403);

      const ownerRead = await request(app.getHttpServer())
        .get(`/reports/saved/${savedReportB.uuid}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(ownerRead.status).toBe(200);
      expect(ownerRead.body?.data?.name).toBe('Aging WIP B');
    });

    it('POST /reports/saved/:uuid/run across workspaces', async () => {
      const res = await request(app.getHttpServer())
        .post(`/reports/saved/${savedReportB.uuid}/run`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });

    it('GET /views/:uuid across workspaces', async () => {
      const res = await request(app.getHttpServer())
        .get(`/views/${savedViewB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });

    it('GET /demo-sessions/:uuid across workspaces', async () => {
      const res = await request(app.getHttpServer())
        .get(`/demo-sessions/${demoSessionB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });

    it('GET /daily-plans/today?workspaceUuid= for a non-member workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/daily-plans/today?workspaceUuid=${workspaceB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });
  });

  describe('same-workspace access still works (2xx)', () => {
    it('GET /reports/saved/:uuid in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/reports/saved/${savedReportA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      expect(res.body?.data?.uuid).toBe(savedReportA.uuid);
    });

    it('PATCH /reports/saved/:uuid in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/reports/saved/${savedReportA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Renamed A' });
      expect(res.status).toBe(200);
      expect(res.body?.data?.name).toBe('Renamed A');

      const followUp = await request(app.getHttpServer())
        .get(`/reports/saved/${savedReportA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(followUp.status).toBe(200);
      expect(followUp.body?.data?.name).toBe('Renamed A');
    });

    it('POST /reports/saved/:uuid/run in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .post(`/reports/saved/${savedReportA.uuid}/run`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBeGreaterThanOrEqual(200);
      expect(res.status).toBeLessThan(300);
    });

    it('GET /views/:uuid in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/views/${savedViewA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      expect(res.body?.data?.uuid).toBe(savedViewA.uuid);
    });

    it('GET /demo-sessions/:uuid in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/demo-sessions/${demoSessionA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      expect(res.body?.data?.uuid).toBe(demoSessionA.uuid);
    });

    it('GET /daily-plans/today?workspaceUuid= in own workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/daily-plans/today?workspaceUuid=${workspaceA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
    });
  });

  describe('query params do not compete with a path workspace anchor', () => {
    it('GET /workspaces/:workspaceUuid/activity?projectUuid= pointing at another workspace returns 200 for a member of both', async () => {
      const res = await request(app.getHttpServer())
        .get(`/workspaces/${workspaceA.uuid}/activity?projectUuid=${projectB.uuid}`)
        .set('Authorization', `Bearer ${tokenBoth}`);
      expect(res.status).toBe(200);
      expect(res.body?.data?.items).toEqual([]);
    });
  });

  describe('GET /demo-sessions list scoping', () => {
    it('returns only the requested workspace sessions for a member', async () => {
      const res = await request(app.getHttpServer())
        .get(`/demo-sessions?workspaceUuid=${workspaceA.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      const items: Array<{ uuid: string }> = res.body?.data?.items ?? [];
      const uuids = items.map((s) => s.uuid);
      expect(uuids).toContain(demoSessionA.uuid);
      expect(uuids).not.toContain(demoSessionB.uuid);
    });

    it('rejects listing without workspaceUuid (400)', async () => {
      const res = await request(app.getHttpServer())
        .get('/demo-sessions')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(400);
    });

    it('rejects listing a non-member workspace (403)', async () => {
      const res = await request(app.getHttpServer())
        .get(`/demo-sessions?workspaceUuid=${workspaceB.uuid}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(403);
    });
  });

  describe('DailyPlannerService asserts membership in the service layer', () => {
    it('getToday rejects a non-member of the workspace', async () => {
      const planner = app.get(DailyPlannerService);
      await expect(planner.getToday(aliceUuid, workspaceB.uuid)).rejects.toMatchObject({
        status: 403,
      });
    });

    it('getPrLinksForToday rejects a non-member of the workspace', async () => {
      const planner = app.get(DailyPlannerService);
      await expect(planner.getPrLinksForToday(aliceUuid, workspaceB.uuid)).rejects.toMatchObject({
        status: 403,
      });
    });

    it('plan mutations reject a non-member of the workspace', async () => {
      const planner = app.get(DailyPlannerService);
      await expect(
        planner.addItem(aliceUuid, workspaceB.uuid, {
          taskUuid: '00000000-0000-4000-8000-000000000000',
        }),
      ).rejects.toMatchObject({ status: 403 });
    });

    it('getToday still works for a member', async () => {
      const planner = app.get(DailyPlannerService);
      const today = await planner.getToday(aliceUuid, workspaceA.uuid);
      expect(today.planDate).toBeDefined();
    });
  });

  describe('DemosService asserts membership in the service layer', () => {
    it('list rejects a non-member caller', async () => {
      const demos = app.get(DemosService);
      await expect(
        demos.list(
          { workspaceUuid: workspaceB.uuid } as Parameters<DemosService['list']>[0],
          aliceUuid,
        ),
      ).rejects.toMatchObject({ status: 403 });
    });
  });
});
