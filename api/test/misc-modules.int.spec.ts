import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { HealthService } from '@/apps/health/health.service';
import { ActivityService } from '@/apps/activity/activity.service';
import { StandupService } from '@/apps/standup/standup.service';
import { SchedulingService } from '@/apps/scheduling/scheduling.service';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { ActivityAction } from '@/common/enums/domain.enums';
import request from 'supertest';

let app: INestApplication;
let health: HealthService;
let activity: ActivityService;
let standup: StandupService;
let scheduling: SchedulingService;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seedWorkspaceProject(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: defaultSpace.uuid,
    name: `${prefix} Project`,
    key: prefix.replace(/[^A-Z]/gi, '').toUpperCase().slice(0, 3) + (counter % 100),
  });
  return { user, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  health = app.get(HealthService);
  activity = app.get(ActivityService);
  standup = app.get(StandupService);
  scheduling = app.get(SchedulingService);
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
});

afterAll(async () => {
  await app.close();
});

describe('Health', () => {
  it('service.check returns ok payload', async () => {
    const result = await health.check();
    expect(result).toHaveProperty('status');
  });

  it('GET /health responds 200 via HTTP', async () => {
    const res = await request(app.getHttpServer()).get('/health');
    expect(res.status).toBe(200);
  });
});

describe('FeatureFlags', () => {
  it('GET /feature-flags returns all 13 catalogue keys', async () => {
    const res = await request(app.getHttpServer()).get('/feature-flags');
    expect(res.status).toBe(200);
    const body = res.body.data ?? res.body;
    const expectedKeys = [
      'authEnabled',
      'watchersEnabled',
      'checklistsEnabled',
      'attachmentsEnabled',
      'reviewRoundsEnabled',
      'ganttEnabled',
      'schedulerEnabled',
      'workloadEnabled',
      'standupEnabled',
      'timesheetsEnabled',
      'squadsEnabled',
      'hrEnabled',
      'importEnabled',
    ];
    for (const key of expectedKeys) {
      expect(body).toHaveProperty(key);
      expect(typeof body[key]).toBe('boolean');
    }
  });
});

describe('Activity', () => {
  it('logs and lists an activity entry', async () => {
    const { user, ws } = await seedWorkspaceProject('act');
    const logged = await activity.log({
      entityType: 'TEST',
      entityId: 123,
      action: ActivityAction.Created,
      actorId: user.id,
      workspaceId: ws.id,
      newValue: { title: 'example' },
    });
    expect(logged.uuid).toBeTruthy();

    const result = await activity.list({
      entityType: 'TEST',
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    expect(result.items.some((i) => i.uuid === logged.uuid)).toBe(true);
  });

  it('filters activity by actor uuid', async () => {
    const { user } = await seedWorkspaceProject('actactor');
    await activity.log({
      entityType: 'USER_SCOPED',
      entityId: 1,
      action: ActivityAction.Updated,
      actorId: user.id,
    });
    const result = await activity.list({
      actorUuid: user.uuid,
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    expect(result.items.every((i) => i.actor?.uuid === user.uuid)).toBe(true);
  });

  it('returns empty list when nothing matches the filter', async () => {
    const result = await activity.list({
      entityType: 'NONE_EVER',
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    expect(result.items).toHaveLength(0);
    expect(result.meta.total).toBe(0);
  });
});

describe('Standup', () => {
  it('generates an (empty) report for a workspace', async () => {
    const { ws } = await seedWorkspaceProject('stu');
    const today = new Date().toISOString().slice(0, 10);
    const data = await standup.generate(ws.uuid, today);
    expect(data.reportDate).toBe(today);
    expect(data.members).toBeInstanceOf(Array);
    expect(data.totalMinutes).toBe(0);
  });

  it('save + history round-trip returns the saved report', async () => {
    const { ws } = await seedWorkspaceProject('stuhist');
    const today = new Date().toISOString().slice(0, 10);
    const data = await standup.generate(ws.uuid, today);
    await standup.saveReport(ws.uuid, today, data);

    const history = await standup.getHistory(ws.uuid);
    expect(history.length).toBeGreaterThanOrEqual(1);
    expect(history[0].reportDate).toBe(today);
  });

  it('throws NotFound on unknown workspace', async () => {
    await expect(
      standup.generate('00000000-0000-0000-0000-000000000000', '2026-01-01'),
    ).rejects.toThrow();
  });
});

describe('Scheduling', () => {
  it('returns a stub response (lifecycle rewrite pending)', async () => {
    const { project } = await seedWorkspaceProject('sched');
    const result = await scheduling.schedule(project.uuid);
    expect(result).toEqual({ scheduled: 0 });
  });
});
