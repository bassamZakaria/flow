import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { Reminder } from '@/data-service/entities/reminder/reminder.entity';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { RemindersService } from '@/apps/reminders/reminders.service';
import { NotificationsService } from '@/apps/notifications/notifications.service';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let spaces: SpacesService;
let projects: ProjectsService;
let tasks: TasksService;
let reminders: RemindersService;
let notifications: NotificationsService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seed(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'U' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const ss = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: ss.items[0].uuid,
    name: `${prefix} P`,
    key: prefix.toUpperCase().slice(0, 3) + counter,
  });
  const task = await tasks.create({ projectUuid: project.uuid, title: 't', creatorUuid: user.uuid });
  return { user, project, task };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  spaces = app.get(SpacesService);
  projects = app.get(ProjectsService);
  tasks = app.get(TasksService);
  reminders = app.get(RemindersService);
  notifications = app.get(NotificationsService);
});

afterAll(async () => {
  await app.close();
});

describe('Reminders', () => {
  it('creates a reminder for a user on a task', async () => {
    const { user, task } = await seed('rc');
    const at = new Date(Date.now() + 60_000).toISOString();
    const row = await reminders.create(task.uuid, { triggerAt: at, note: 'ping me' }, user.uuid);
    expect(row.uuid).toBeTruthy();
    expect(row.note).toBe('ping me');
    expect(row.firedAt ?? null).toBeNull();
  });

  it('lists reminders for the caller on a task (not others)', async () => {
    const { user, task } = await seed('rl');
    const other = await users.create({ email: ue('o'), firstName: 'O', lastName: 'U' });
    const at = new Date(Date.now() + 60_000).toISOString();
    await reminders.create(task.uuid, { triggerAt: at }, user.uuid);
    await reminders.create(task.uuid, { triggerAt: at }, other.uuid);
    const mine = await reminders.listForTask(task.uuid, user.uuid);
    expect(mine.length).toBe(1);
  });

  it('delete removes the reminder', async () => {
    const { user, task } = await seed('rd');
    const at = new Date(Date.now() + 60_000).toISOString();
    const row = await reminders.create(task.uuid, { triggerAt: at }, user.uuid);
    await reminders.remove(row.uuid, user.uuid);
    const rest = await reminders.listForTask(task.uuid, user.uuid);
    expect(rest.length).toBe(0);
  });

  it('firePending emits a TASK_REMINDER notification exactly once per row', async () => {
    const { user, task } = await seed('rf');
    const past = new Date(Date.now() - 60_000).toISOString();
    await reminders.create(task.uuid, { triggerAt: past, note: 'hi' }, user.uuid);
    const first = await reminders.firePending();
    expect(first).toBe(1);
    // Second pass should fire nothing because firedAt is now set.
    const second = await reminders.firePending();
    expect(second).toBe(0);
    const list = await notifications.listForUser(user.uuid, { page: 1, pageSize: 10, skip: 0, take: 10, type: 'TASK_REMINDER' });
    expect(list.items.length).toBe(1);
  });

  it('caps a single firePending pass at 500 claimed rows', async () => {
    const { user, task } = await seed('rcap');
    const repo = app.get(DataSource).getRepository(Reminder);
    const past = new Date(Date.now() - 60_000);
    const rows = Array.from({ length: 501 }, () =>
      repo.create({
        taskId: task.id,
        taskUuid: task.uuid,
        userId: user.id,
        triggerAt: past,
        note: null,
      }),
    );
    await repo.save(rows, { chunk: 100 });
    const first = await reminders.firePending();
    expect(first).toBe(500);
    const second = await reminders.firePending();
    expect(second).toBe(1);
  });

  it('un-claims the row when notification dispatch fails so the next tick retries', async () => {
    const { user, task } = await seed('rretry');
    const past = new Date(Date.now() - 60_000).toISOString();
    await reminders.create(task.uuid, { triggerAt: past, note: 'retry me' }, user.uuid);
    const spy = jest
      .spyOn(notifications, 'notifyMany')
      .mockRejectedValueOnce(new Error('notify boom'));
    try {
      const first = await reminders.firePending();
      expect(first).toBe(0);
      const rows = await reminders.listForTask(task.uuid, user.uuid);
      expect(rows[0].firedAt ?? null).toBeNull();
      const second = await reminders.firePending();
      expect(second).toBe(1);
    } finally {
      spy.mockRestore();
    }
    const list = await notifications.listForUser(user.uuid, {
      page: 1, pageSize: 10, skip: 0, take: 10, type: 'TASK_REMINDER',
    });
    expect(list.items.length).toBe(1);
  });

  it('upcoming filter excludes past + already-fired rows', async () => {
    const { user, task } = await seed('ru');
    const past = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 3_600_000).toISOString();
    await reminders.create(task.uuid, { triggerAt: past }, user.uuid);
    await reminders.create(task.uuid, { triggerAt: future }, user.uuid);
    const upcoming = await reminders.listForUser(user.uuid, { upcomingOnly: true });
    expect(upcoming.length).toBe(1);
  });
});
