import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { TimeTrackingService } from '@/apps/time-tracking/time-tracking.service';
import { StandupService } from '@/apps/standup/standup.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let time: TimeTrackingService;
let standup: StandupService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seedWorkspaceWithUsers(prefix: string) {
  const owner = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'Owner' });
  const dev = await users.create({ email: ue(prefix + 'dev'), firstName: prefix, lastName: 'Dev' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: owner.uuid });
  await workspaces.addMember(ws.uuid, { userUuid: dev.uuid, role: WorkspaceRole.Member });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const space = wsSpaces.items[0];
  const project = await projects.create({
    workspaceUuid: ws.uuid, spaceUuid: space.uuid, name: `${prefix} P`, key: `${prefix.toUpperCase().slice(0, 3)}${counter}`,
  });
  return { owner, dev, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  time = app.get(TimeTrackingService);
  standup = app.get(StandupService);
});

afterAll(async () => {
  await app.close();
});

describe('Standup — manual entries and suggestions', () => {
  it('saveManualEntry persists and upserts per (workspace, user, date)', async () => {
    const { owner, ws } = await seedWorkspaceWithUsers('sv');
    const date = '2026-04-22';

    const first = await standup.saveManualEntry(ws.uuid, owner.uuid, date, {
      yesterday: 'Shipped A', today: 'Shipping B', blockers: '',
    });
    expect(first.yesterday).toBe('Shipped A');

    const second = await standup.saveManualEntry(ws.uuid, owner.uuid, date, {
      yesterday: 'Shipped A and C', today: 'Shipping B', blockers: 'Waiting on design',
    });
    expect(second.uuid).toBe(first.uuid);
    expect(second.yesterday).toBe('Shipped A and C');
    expect(second.blockers).toBe('Waiting on design');
  });

  it('generate returns per-member suggestions populated from overdue + today tasks', async () => {
    const { owner, ws, project } = await seedWorkspaceWithUsers('gen');
    const overdue = await tasks.create({
      projectUuid: project.uuid, title: 'Overdue work', assigneeUuid: owner.uuid,
    });
    await tasks.update(overdue.uuid, { dueDate: new Date(Date.now() - 1000 * 60 * 60 * 48) });
    const dueToday = await tasks.create({
      projectUuid: project.uuid, title: 'Due today task', assigneeUuid: owner.uuid,
    });
    await tasks.update(dueToday.uuid, { dueDate: new Date() });

    const today = new Date().toISOString().slice(0, 10);
    const report = await standup.generate(ws.uuid, today);
    const me = report.members.find((m) => m.user.uuid === owner.uuid);
    expect(me).toBeTruthy();
    expect(me!.suggestions.blockers).toContain('Overdue work');
    expect(me!.suggestions.today).toContain('Due today task');
  });

  it('generate includes a member’s saved manual entry in their manualEntry field', async () => {
    const { owner, ws } = await seedWorkspaceWithUsers('mr');
    const date = new Date().toISOString().slice(0, 10);
    await standup.saveManualEntry(ws.uuid, owner.uuid, date, {
      yesterday: 'Fixed bug #42', today: 'Writing tests', blockers: '',
    });
    const report = await standup.generate(ws.uuid, date);
    const me = report.members.find((m) => m.user.uuid === owner.uuid);
    expect(me!.manualEntry.yesterday).toBe('Fixed bug #42');
    expect(me!.manualEntry.today).toBe('Writing tests');
  });
});
