import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { StandupService } from '@/apps/standup/standup.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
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
  standup = app.get(StandupService);
});

afterAll(async () => {
  await app.close();
});

describe('Standup — auto-generated suggestions', () => {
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

  it('getHistoryBatch returns saved reports with per-member summaries', async () => {
    const { owner, ws, project } = await seedWorkspaceWithUsers('batch');
    await tasks.create({ projectUuid: project.uuid, title: 'Task A', assigneeUuid: owner.uuid });
    const today = new Date().toISOString().slice(0, 10);
    const generated = await standup.generate(ws.uuid, today);
    await standup.saveReport(ws.uuid, today, generated);

    const batch = await standup.getHistoryBatch(ws.uuid, 14);
    expect(batch.length).toBeGreaterThan(0);
    const item = batch.find((b) => b.reportDate === today);
    expect(item).toBeTruthy();
    expect(item!.perMember.some((p) => p.userUuid === owner.uuid)).toBe(true);
    expect(item!.totalMembers).toBeGreaterThanOrEqual(1);
  });
});
