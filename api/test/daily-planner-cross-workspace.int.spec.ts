import { INestApplication, ForbiddenException } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { DailyPlannerService } from '@/apps/daily-planner/daily-planner.service';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let planner: DailyPlannerService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

function makeKey(prefix: string): string {
  const base = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3);
  const suffix =
    String.fromCharCode(65 + (counter % 26)) +
    String.fromCharCode(65 + ((counter / 26) | 0) % 26);
  return (base + suffix).slice(0, 5);
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  planner = app.get(DailyPlannerService);
});

afterAll(async () => {
  await app.close();
});

describe('DailyPlannerService.addItem — cross-workspace guard', () => {
  it('rejects adding a task whose project belongs to a different workspace', async () => {
    const user = await users.create({
      email: ue('xwsUser'),
      firstName: 'X',
      lastName: 'User',
    });
    const wsA = await workspaces.create({ name: 'WS A', ownerUuid: user.uuid });
    const wsB = await workspaces.create({ name: 'WS B', ownerUuid: user.uuid });

    const wsBSpaces = await spaces.listForWorkspace(wsB.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    });
    const projectInB = await projects.create({
      workspaceUuid: wsB.uuid,
      spaceUuid: wsBSpaces.items[0].uuid,
      name: 'B project',
      key: makeKey('xwsB'),
    });
    const taskInB = await tasks.create({
      projectUuid: projectInB.uuid,
      title: 'task in workspace B',
    });

    await expect(
      planner.addItem(user.uuid, wsA.uuid, { taskUuid: taskInB.uuid }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('still allows adding a task from the same workspace', async () => {
    const user = await users.create({
      email: ue('sameWsUser'),
      firstName: 'S',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'WS Same', ownerUuid: user.uuid });
    const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    });
    const project = await projects.create({
      workspaceUuid: ws.uuid,
      spaceUuid: wsSpaces.items[0].uuid,
      name: 'Same project',
      key: makeKey('xwsSame'),
    });
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'in-workspace task',
    });

    const today = await planner.addItem(user.uuid, ws.uuid, { taskUuid: task.uuid });
    expect(today.items).toHaveLength(1);
    expect(today.items[0].taskUuid).toBe(task.uuid);
  });
});
