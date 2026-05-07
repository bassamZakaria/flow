import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { PullRequestsService } from '@/apps/pull-requests/pull-requests.service';
import { DailyPlannerService } from '@/apps/daily-planner/daily-planner.service';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let prs: PullRequestsService;
let planner: DailyPlannerService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

function makeLetterKey(prefix: string): string {
  const base = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3);
  const suffix = String.fromCharCode(65 + (counter % 26)) + String.fromCharCode(65 + ((counter / 26) | 0) % 26);
  return (base + suffix).slice(0, 5);
}

async function seedTask(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const key = makeLetterKey(prefix);
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: defaultSpace.uuid,
    name: `${prefix} Project`,
    key,
  });
  const task = await tasks.create({ projectUuid: project.uuid, title: `${prefix} task` });
  return { user, ws, project, task };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  prs = app.get(PullRequestsService);
  planner = app.get(DailyPlannerService);
});

afterAll(async () => {
  await app.close();
});

describe('DailyPlannerService.getPrLinksForToday', () => {
  it('returns {} when no plan exists', async () => {
    const { user, ws } = await seedTask('plnEmpty');
    const result = await planner.getPrLinksForToday(user.uuid, ws.uuid);
    expect(result.linksByTaskUuid).toEqual({});
  });

  it('returns {} when the plan exists but has no items', async () => {
    const { user, ws } = await seedTask('plnNoItems');
    // Force plan creation by reading today.
    await planner.getToday(user.uuid, ws.uuid);
    const result = await planner.getPrLinksForToday(user.uuid, ws.uuid);
    expect(result.linksByTaskUuid).toEqual({});
  });

  it('groups multiple PR urls per task on today', async () => {
    const { user, ws, task } = await seedTask('plnTwoPRs');
    await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/1');
    await prs.addToTask(task.uuid, 'https://github.com/acme/repo/pull/2');
    await planner.addItem(user.uuid, ws.uuid, { taskUuid: task.uuid });

    const result = await planner.getPrLinksForToday(user.uuid, ws.uuid);
    expect(Object.keys(result.linksByTaskUuid)).toEqual([task.uuid]);
    expect(result.linksByTaskUuid[task.uuid].sort()).toEqual([
      'https://github.com/acme/repo/pull/1',
      'https://github.com/acme/repo/pull/2',
    ]);
  });

  it('excludes PRs whose tasks are not on the plan', async () => {
    const { user, ws, project } = await seedTask('plnFilter');
    const onPlan = await tasks.create({ projectUuid: project.uuid, title: 'on-plan' });
    const offPlan = await tasks.create({ projectUuid: project.uuid, title: 'off-plan' });
    await prs.addToTask(onPlan.uuid, 'https://github.com/acme/repo/pull/10');
    await prs.addToTask(offPlan.uuid, 'https://github.com/acme/repo/pull/20');
    await planner.addItem(user.uuid, ws.uuid, { taskUuid: onPlan.uuid });

    const result = await planner.getPrLinksForToday(user.uuid, ws.uuid);
    expect(result.linksByTaskUuid).toEqual({
      [onPlan.uuid]: ['https://github.com/acme/repo/pull/10'],
    });
  });
});
