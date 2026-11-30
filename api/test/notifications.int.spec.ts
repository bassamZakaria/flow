import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { NotificationsService } from '@/apps/notifications/notifications.service';
import { TaskOverallStatus, WorkspaceRole } from '@/common/enums/domain.enums';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let spaces: SpacesService;
let projects: ProjectsService;
let tasks: TasksService;
let notifications: NotificationsService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function join(wsUuid: string, ...members: Array<{ uuid: string }>) {
  for (const m of members) await workspaces.addMember(wsUuid, { userUuid: m.uuid, role: WorkspaceRole.Member });
}

async function seedWorkspaceWithProject(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: wsSpaces.items[0].uuid,
    name: `${prefix} Project`,
    key: prefix.toUpperCase().slice(0, 3) + counter,
  });
  return { user, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  spaces = app.get(SpacesService);
  projects = app.get(ProjectsService);
  tasks = app.get(TasksService);
  notifications = app.get(NotificationsService);
});

afterAll(async () => {
  await app.close();
});

describe('Notifications', () => {
  it('mentioning a user in a comment creates one MENTION for them, not the author', async () => {
    const { user: author, project, ws } = await seedWorkspaceWithProject('nmen');
    const mentioned = await users.create({ email: ue('m'), firstName: 'Target', lastName: 'User' });
    await join(ws.uuid, mentioned);
    const task = await tasks.create({ projectUuid: project.uuid, title: 'hi', creatorUuid: author.uuid });

    await tasks.addComment(task.uuid, {
      content: `ping @[Target User](${mentioned.uuid}) and @[Self](${author.uuid})`,
      authorUuid: author.uuid,
    });

    const mentionList = await notifications.listForUser(mentioned.uuid, { page: 1, pageSize: 50, skip: 0, take: 50, type: 'MENTION' });
    expect(mentionList.items.length).toBe(1);
    const outsider = await users.create({ email: ue('out'), firstName: 'Out', lastName: 'Sider' });
    await tasks.addComment(task.uuid, { content: `hey @[Out](${outsider.uuid})`, authorUuid: author.uuid });
    expect(await notifications.unreadCount(outsider.uuid)).toBe(0);
    const authorList = await notifications.listForUser(author.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(authorList.items.length).toBe(0);
  });

  it('commenting on a task with watchers creates COMMENT_ON_WATCHED for each non-author watcher', async () => {
    const { user: author, project, ws } = await seedWorkspaceWithProject('nwat');
    const w1 = await users.create({ email: ue('w1'), firstName: 'W1', lastName: 'W' });
    const w2 = await users.create({ email: ue('w2'), firstName: 'W2', lastName: 'W' });
    await join(ws.uuid, w1, w2);
    const task = await tasks.create({ projectUuid: project.uuid, title: 't', creatorUuid: author.uuid });
    await tasks.addWatcher(task.uuid, w1.uuid);
    await tasks.addWatcher(task.uuid, w2.uuid);
    await tasks.addWatcher(task.uuid, author.uuid);

    await tasks.addComment(task.uuid, { content: 'hello watchers', authorUuid: author.uuid });

    for (const w of [w1, w2]) {
      const l = await notifications.listForUser(w.uuid, { page: 1, pageSize: 50, skip: 0, take: 50, type: 'COMMENT_ON_WATCHED' });
      expect(l.items.length).toBe(1);
    }
    const authorList = await notifications.listForUser(author.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(authorList.items.length).toBe(0);
  });

  it('mentioned watchers only get the MENTION (not duplicate COMMENT_ON_WATCHED)', async () => {
    const { user: author, project, ws } = await seedWorkspaceWithProject('nboth');
    const both = await users.create({ email: ue('both'), firstName: 'Both', lastName: 'U' });
    await join(ws.uuid, both);
    const task = await tasks.create({ projectUuid: project.uuid, title: 't', creatorUuid: author.uuid });
    await tasks.addWatcher(task.uuid, both.uuid);

    await tasks.addComment(task.uuid, {
      content: `yo @[Both](${both.uuid})`,
      authorUuid: author.uuid,
    });

    const all = await notifications.listForUser(both.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(all.items.length).toBe(1);
    expect(all.items[0].type).toBe('MENTION');
  });

  it('assignee change emits ASSIGNED_TO_ME to the new assignee only', async () => {
    const { user: author, ws, project } = await seedWorkspaceWithProject('nass');
    const alice = await users.create({ email: ue('a'), firstName: 'Alice', lastName: 'X' });
    const bob = await users.create({ email: ue('b'), firstName: 'Bob', lastName: 'X' });

    const { DataSource } = await import('typeorm');
    const ds = app.get(DataSource);
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: alice.id, role: WorkspaceRole.Member }));
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: bob.id, role: WorkspaceRole.Member }));

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 't',
      creatorUuid: author.uuid,
      assigneeUuid: alice.uuid,
    });

    // Task-level assignee is derived from the active lifecycle step (or, if no
    // step is Active, the first non-Done/Skipped step in position order).
    // Change THAT step so the sync flips task.assigneeId — Postgres does not
    // guarantee row order on an unordered `findOne`, so we sort explicitly.
    const { TaskLifecycleStep } = await import('@/data-service/entities/task/task-lifecycle-step.entity');
    const { LifecycleStepStatus } = await import('@/common/enums/domain.enums');
    const allTaskSteps = await ds.getRepository(TaskLifecycleStep).find({
      where: { taskId: task.id },
      order: { position: 'ASC' },
    });
    const aliceSteps = allTaskSteps.filter((s) => (s.assigneeIds ?? []).includes(String(alice.id)));
    const activeStep =
      aliceSteps.find((s) => s.status === LifecycleStepStatus.Active) ??
      aliceSteps.find(
        (s) =>
          s.status !== LifecycleStepStatus.Done &&
          s.status !== LifecycleStepStatus.Skipped,
      ) ??
      aliceSteps[0];
    await tasks.updateLifecycleStep(activeStep!.uuid, { assigneeUuids: [bob.uuid] });

    const bobList = await notifications.listForUser(bob.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(bobList.items.length).toBe(1);
    expect(bobList.items[0].type).toBe('ASSIGNED_TO_ME');
    const aliceList = await notifications.listForUser(alice.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    expect(aliceList.items.length).toBe(0);
  });

  it('status change on a watched task notifies watchers', async () => {
    const { user: author, project, ws } = await seedWorkspaceWithProject('nstat');
    const watcher = await users.create({ email: ue('s'), firstName: 'S', lastName: 'W' });
    await join(ws.uuid, watcher);
    const task = await tasks.create({ projectUuid: project.uuid, title: 't', creatorUuid: author.uuid });
    await tasks.addWatcher(task.uuid, watcher.uuid);

    await tasks.update(task.uuid, { overallStatus: TaskOverallStatus.Done });

    const list = await notifications.listForUser(watcher.uuid, { page: 1, pageSize: 50, skip: 0, take: 50, type: 'STATUS_CHANGED_ON_WATCHED' });
    expect(list.items.length).toBe(1);
  });

  it('unreadCount + markRead + markAllRead work per user', async () => {
    const { user: author, project, ws } = await seedWorkspaceWithProject('nread');
    const target = await users.create({ email: ue('r'), firstName: 'R', lastName: 'X' });
    await join(ws.uuid, target);
    const task = await tasks.create({ projectUuid: project.uuid, title: 't', creatorUuid: author.uuid });
    await tasks.addComment(task.uuid, {
      content: `@[R](${target.uuid}) hi`,
      authorUuid: author.uuid,
    });
    await tasks.addComment(task.uuid, {
      content: `@[R](${target.uuid}) hi again`,
      authorUuid: author.uuid,
    });

    expect(await notifications.unreadCount(target.uuid)).toBe(2);

    const l = await notifications.listForUser(target.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    await notifications.markRead(l.items[0].uuid, target.uuid);
    expect(await notifications.unreadCount(target.uuid)).toBe(1);

    const updated = await notifications.markAllRead(target.uuid);
    expect(updated).toBe(1);
    expect(await notifications.unreadCount(target.uuid)).toBe(0);
  });
});
