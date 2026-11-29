import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { DataSource } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskRelationship } from '@/data-service/entities/task/task-relationship.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { TaskWatcher } from '@/data-service/entities/task/task-watcher.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import {
  DependencyType,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  WorkspaceRole,
} from '@/common/enums/domain.enums';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import request from 'supertest';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { PermissionKey } from '@/common/enums/permission.enums';
import { mintTestToken } from './helpers/auth-token';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let ds: DataSource;

let counter = 0;
function uniqueEmail(prefix: string) {
  return `${prefix}-${++counter}@test.local`;
}

async function seedProjectWithUser(prefix: string) {
  const user = await users.create({
    email: uniqueEmail(prefix),
    firstName: prefix,
    lastName: 'User',
  });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: defaultSpace.uuid,
    name: `${prefix} Project`,
    key: prefix.toUpperCase().slice(0, 3) + counter,
  });
  return { user, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  ds = app.get(DataSource);
});

afterAll(async () => {
  await app.close();
});

// =========================================================================
// Task Creation (POST /tasks)
// =========================================================================
describe('Task Creation', () => {
  let user: User;
  let project: Project;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('create');
    user = seed.user;
    project = seed.project;
  });

  it('1. creates task with minimal fields (projectUuid + title)', async () => {
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Minimal task',
    });

    expect(task.uuid).toBeDefined();
    expect(task.title).toBe('Minimal task');
    expect(task.taskNumber).toBe(1);
    expect(task.projectId).toBe(project.id);
  });

  it('2. creates task with all optional fields', async () => {
    const dueDate = new Date('2026-06-01');
    const startDate = new Date('2026-05-01');
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Full task',
      description: 'Detailed description',
      type: TaskType.Task,
      priority: TaskPriority.High,
      assigneeUuid: user.uuid,
      dueDate,
      startDate,
    });

    expect(task.title).toBe('Full task');
    expect(task.description).toBe('Detailed description');
    expect(task.type).toBe(TaskType.Task);
    expect(task.priority).toBe(TaskPriority.High);
    expect(task.assigneeId).toBe(user.id);
    expect(task.dueDate).toBeTruthy();
    expect(task.startDate).toBeTruthy();
  });

  it('3. creates task of type BUG with full lifecycle steps', async () => {
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Bug task',
      type: TaskType.Bug,
    });

    const steps = await ds
      .getRepository(TaskLifecycleStep)
      .find({ where: { taskId: task.id } });
    expect(steps.length).toBeGreaterThan(0);
  });

  it('4. creates task of type EPIC with 0 lifecycle steps', async () => {
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Epic task',
      type: TaskType.Epic,
    });

    const steps = await ds
      .getRepository(TaskLifecycleStep)
      .find({ where: { taskId: task.id } });
    expect(steps).toHaveLength(0);
  });

  it('5. task numbers are sequential per project (1, 2, 3...)', async () => {
    const seed = await seedProjectWithUser('seq');

    const t1 = await tasks.create({ projectUuid: seed.project.uuid, title: 'seq-1' });
    const t2 = await tasks.create({ projectUuid: seed.project.uuid, title: 'seq-2' });
    const t3 = await tasks.create({ projectUuid: seed.project.uuid, title: 'seq-3' });

    expect(t1.taskNumber).toBe(1);
    expect(t2.taskNumber).toBe(2);
    expect(t3.taskNumber).toBe(3);
  });

  it('6. task numbers are independent across projects', async () => {
    const seedA = await seedProjectWithUser('indA');
    const seedB = await seedProjectWithUser('indB');

    const tA1 = await tasks.create({ projectUuid: seedA.project.uuid, title: 'A-1' });
    const tB1 = await tasks.create({ projectUuid: seedB.project.uuid, title: 'B-1' });
    const tA2 = await tasks.create({ projectUuid: seedA.project.uuid, title: 'A-2' });

    expect(tA1.taskNumber).toBe(1);
    expect(tB1.taskNumber).toBe(1);
    expect(tA2.taskNumber).toBe(2);
  });

  it('7. created task has overallStatus=TODO', async () => {
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Status check',
    });

    expect(task.overallStatus).toBe(TaskOverallStatus.Todo);
  });

  it('8. created task gets assigned to default board column', async () => {
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Column check',
    });

    expect(task.boardColumnId).toBeTruthy();

    const column = await ds.getRepository(BoardColumn).findOneBy({ id: task.boardColumnId! });
    expect(column).toBeTruthy();
    expect(column!.name).toBe('Backlog');
  });

  it('9. creates task with parentTaskUuid (subtask)', async () => {
    const parent = await tasks.create({
      projectUuid: project.uuid,
      title: 'Parent',
    });

    const child = await tasks.create({
      projectUuid: project.uuid,
      title: 'Child',
      parentTaskUuid: parent.uuid,
    });

    expect(child.parentTaskId).toBe(parent.id);
  });

  it('10. create task with non-existent projectUuid returns 404', async () => {
    await expect(
      tasks.create({
        projectUuid: '00000000-0000-0000-0000-000000000000',
        title: 'Ghost project',
      }),
    ).rejects.toThrow(/not found/i);
  });
});

// =========================================================================
// Comments (POST /tasks/:uuid/comments)
// =========================================================================
describe('Comments', () => {
  let user: User;
  let project: Project;
  let task: Task;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('comm');
    user = seed.user;
    project = seed.project;
    task = await tasks.create({ projectUuid: project.uuid, title: 'Commentable task' });
  });

  it('11. adds comment with content and authorUuid', async () => {
    const comment = await tasks.addComment(task.uuid, {
      content: 'This is a comment',
      authorUuid: user.uuid,
    });

    expect(comment.uuid).toBeDefined();
    expect(comment.content).toBe('This is a comment');
    expect(comment.authorId).toBe(user.id);
    expect(comment.taskId).toBe(task.id);
  });

  it('12. adds comment without authorUuid (anonymous)', async () => {
    const comment = await tasks.addComment(task.uuid, {
      content: 'Anonymous comment',
    });

    expect(comment.uuid).toBeDefined();
    expect(comment.content).toBe('Anonymous comment');
    expect(comment.authorId).toBeNull();
  });

  it('13. add comment to non-existent task returns 404', async () => {
    await expect(
      tasks.addComment('00000000-0000-0000-0000-000000000000', {
        content: 'Ghost comment',
      }),
    ).rejects.toThrow(/not found/i);
  });
});

// =========================================================================
// Checklists (POST /tasks/:uuid/checklists + POST /checklists/:uuid/items)
// =========================================================================
describe('Checklists', () => {
  let user: User;
  let project: Project;
  let task: Task;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('chk');
    user = seed.user;
    project = seed.project;
    task = await tasks.create({ projectUuid: project.uuid, title: 'Checklistable task' });
  });

  it('14. creates checklist with position auto-set', async () => {
    const checklist = await tasks.addChecklist(task.uuid, { name: 'First checklist' });

    expect(checklist.uuid).toBeDefined();
    expect(checklist.name).toBe('First checklist');
    expect(checklist.position).toBe(1);
    expect(checklist.taskId).toBe(task.id);
  });

  it('15. creates multiple checklists with incrementing positions', async () => {
    const cl2 = await tasks.addChecklist(task.uuid, { name: 'Second checklist' });
    const cl3 = await tasks.addChecklist(task.uuid, { name: 'Third checklist' });

    expect(cl2.position).toBe(2);
    expect(cl3.position).toBe(3);
  });

  it('16. adds checklist item', async () => {
    const checklist = await tasks.addChecklist(task.uuid, { name: 'Items CL' });
    const item = await tasks.addChecklistItem(checklist.uuid, { name: 'Do something' });

    expect(item.uuid).toBeDefined();
    expect(item.name).toBe('Do something');
    expect(item.checklistId).toBe(checklist.id);
    expect(item.resolved).toBe(false);
  });

  it('17. adds checklist item with assigneeUuid', async () => {
    const checklist = await tasks.addChecklist(task.uuid, { name: 'Assigned CL' });
    const item = await tasks.addChecklistItem(checklist.uuid, {
      name: 'Assigned item',
      assigneeUuid: user.uuid,
    });

    expect(item.assigneeId).toBe(user.id);
  });
});

// =========================================================================
// Relationships (POST /tasks/:uuid/relationships)
// =========================================================================
describe('Relationships', () => {
  let project: Project;
  let taskA: Task;
  let taskB: Task;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('rel');
    project = seed.project;
    taskA = await tasks.create({ projectUuid: project.uuid, title: 'Rel A' });
    taskB = await tasks.create({ projectUuid: project.uuid, title: 'Rel B' });
  });

  it('18. creates relationship between two tasks', async () => {
    const rel = await tasks.addRelationship(taskA.uuid, {
      targetTaskUuid: taskB.uuid,
      label: 'related to',
    });

    expect(rel.uuid).toBeDefined();
    expect(rel.label).toBe('related to');

    const row = await ds.getRepository(TaskRelationship).findOneBy({ uuid: rel.uuid });
    expect(row).toBeTruthy();
  });

  it('19. creating duplicate relationship returns existing (idempotent)', async () => {
    const rel1 = await tasks.addRelationship(taskA.uuid, { targetTaskUuid: taskB.uuid });
    const rel2 = await tasks.addRelationship(taskA.uuid, { targetTaskUuid: taskB.uuid });

    expect(rel1.uuid).toBe(rel2.uuid);
  });

  it('20. self-link is rejected with bad request', async () => {
    await expect(
      tasks.addRelationship(taskA.uuid, { targetTaskUuid: taskA.uuid }),
    ).rejects.toThrow(/cannot link a task to itself/i);
  });
});

// =========================================================================
// Dependencies (POST /tasks/:uuid/dependencies)
// =========================================================================
describe('Dependencies', () => {
  let project: Project;
  let taskA: Task;
  let taskB: Task;
  let taskC: Task;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('dep');
    project = seed.project;
    taskA = await tasks.create({ projectUuid: project.uuid, title: 'Dep A' });
    taskB = await tasks.create({ projectUuid: project.uuid, title: 'Dep B' });
    taskC = await tasks.create({ projectUuid: project.uuid, title: 'Dep C' });
  });

  it('21. creates dependency with successorUuid', async () => {
    const dep = await tasks.addDependency(taskA.uuid, { successorUuid: taskB.uuid });

    expect(dep.uuid).toBeDefined();
    expect(dep.predecessorTaskId).toBe(taskA.id);
    expect(dep.successorTaskId).toBe(taskB.id);
  });

  it('22. creates dependency with dependencyType stored correctly', async () => {
    const dep = await tasks.addDependency(taskA.uuid, {
      successorUuid: taskC.uuid,
      dependencyType: DependencyType.StartToStart,
    });

    expect(dep.dependencyType).toBe(DependencyType.StartToStart);

    const row = await ds.getRepository(TaskDependency).findOneBy({ uuid: dep.uuid });
    expect(row!.dependencyType).toBe(DependencyType.StartToStart);
  });

  it('23. self-dependency is rejected', async () => {
    await expect(
      tasks.addDependency(taskA.uuid, { successorUuid: taskA.uuid }),
    ).rejects.toThrow(/cannot depend on itself/i);
  });

  it('24. default dependencyType is FINISH_TO_START', async () => {
    const seed = await seedProjectWithUser('deftype');
    const t1 = await tasks.create({ projectUuid: seed.project.uuid, title: 'DT1' });
    const t2 = await tasks.create({ projectUuid: seed.project.uuid, title: 'DT2' });

    const dep = await tasks.addDependency(t1.uuid, { successorUuid: t2.uuid });

    expect(dep.dependencyType).toBe(DependencyType.FinishToStart);
  });
});

// =========================================================================
// Watchers (POST /tasks/:uuid/watchers)
// =========================================================================
describe('Watchers', () => {
  let user: User;
  let project: Project;
  let task: Task;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('watch');
    user = seed.user;
    project = seed.project;
    task = await tasks.create({ projectUuid: project.uuid, title: 'Watchable task' });
  });

  it('25. adds watcher and returns user', async () => {
    const returned = await tasks.addWatcher(task.uuid, user.uuid);

    expect(returned.uuid).toBe(user.uuid);

    const watchers = await ds.getRepository(TaskWatcher).find({ where: { taskId: task.id } });
    expect(watchers).toHaveLength(1);
    expect(watchers[0].userId).toBe(user.id);
  });

  it('26. adding same watcher twice is idempotent (no error)', async () => {
    const first = await tasks.addWatcher(task.uuid, user.uuid);
    const second = await tasks.addWatcher(task.uuid, user.uuid);

    expect(first.uuid).toBe(second.uuid);

    const watchers = await ds.getRepository(TaskWatcher).find({ where: { taskId: task.id } });
    expect(watchers).toHaveLength(1);
  });
});

// =========================================================================
// Move (POST /tasks/:uuid/move)
// =========================================================================
describe('Move', () => {
  let project: Project;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('move');
    project = seed.project;
  });

  it('27. moves task to different column — position and columnId updated', async () => {
    const task = await tasks.create({ projectUuid: project.uuid, title: 'Movable' });
    const originalColumnId = task.boardColumnId;

    const columns = await ds.getRepository(BoardColumn).find({
      where: { boardId: project.defaultBoardId! },
      order: { position: 'ASC' },
    });
    const targetColumn = columns.find((c) => c.id !== originalColumnId)!;

    const moved = await tasks.move(task.uuid, { boardColumnUuid: targetColumn.uuid });

    expect(moved.boardColumnId).toBe(targetColumn.id);
    expect(moved.boardColumnId).not.toBe(originalColumnId);
  });

  it('28. moves with afterUuid — position computed correctly', async () => {
    const columns = await ds.getRepository(BoardColumn).find({
      where: { boardId: project.defaultBoardId! },
      order: { position: 'ASC' },
    });
    const col = columns[0];

    const t1 = await tasks.create({ projectUuid: project.uuid, title: 'Move-1' });
    const t2 = await tasks.create({ projectUuid: project.uuid, title: 'Move-2' });
    const t3 = await tasks.create({ projectUuid: project.uuid, title: 'Move-3' });

    const moved = await tasks.move(t3.uuid, {
      boardColumnUuid: col.uuid,
      afterUuid: t1.uuid,
      beforeUuid: t2.uuid,
    });

    const refreshedT1 = await ds.getRepository(Task).findOneBy({ id: t1.id });
    const refreshedT2 = await ds.getRepository(Task).findOneBy({ id: t2.id });

    expect(moved.position).toBeGreaterThan(refreshedT1!.position);
    expect(moved.position).toBeLessThan(refreshedT2!.position);
  });
});

// =========================================================================
// Bulk Update (POST /tasks/bulk)
// =========================================================================
describe('Bulk Update', () => {
  let project: Project;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('bulk');
    project = seed.project;
  });

  it('29. bulk updates priority on multiple tasks', async () => {
    const t1 = await tasks.create({ projectUuid: project.uuid, title: 'Bulk-1' });
    const t2 = await tasks.create({ projectUuid: project.uuid, title: 'Bulk-2' });
    const t3 = await tasks.create({ projectUuid: project.uuid, title: 'Bulk-3' });

    const count = await tasks.bulkUpdate({
      uuids: [t1.uuid, t2.uuid, t3.uuid],
      patch: { priority: TaskPriority.Urgent },
    });

    expect(count).toBe(3);

    const updated = await ds.getRepository(Task).find({
      where: [{ id: t1.id }, { id: t2.id }, { id: t3.id }],
    });
    for (const t of updated) {
      expect(t.priority).toBe(TaskPriority.Urgent);
    }
  });

  it('30. empty uuids array returns 0', async () => {
    const count = await tasks.bulkUpdate({
      uuids: [],
      patch: { priority: TaskPriority.Low },
    });

    expect(count).toBe(0);
  });
});

// =========================================================================
// Bulk routes over HTTP — guards against the two regressions that the
// service-only tests above cannot catch: (C1) `tasks/bulk*` being shadowed by
// `tasks/:uuid` when declared after it, and (C2) `BulkUpdateTasksDto.patch`
// being stripped by forbidNonWhitelisted when undecorated.
// =========================================================================
describe('Bulk routes over HTTP', () => {
  let project: Project;
  let token: string;

  beforeAll(async () => {
    const seed = await seedProjectWithUser('bulk-http');
    project = seed.project;
    token = (await mintTestToken(app, seed.user.email)).token;
  });

  it('POST /tasks/bulk validates and applies the nested patch (C2)', async () => {
    const t1 = await tasks.create({ projectUuid: project.uuid, title: 'BH-1' });
    const t2 = await tasks.create({ projectUuid: project.uuid, title: 'BH-2' });

    const res = await request(app.getHttpServer())
      .post('/tasks/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({ uuids: [t1.uuid, t2.uuid], patch: { priority: TaskPriority.High } });

    expect(res.status).toBeLessThan(400);
    const rows = await ds.getRepository(Task).find({ where: [{ id: t1.id }, { id: t2.id }] });
    for (const t of rows) expect(t.priority).toBe(TaskPriority.High);
  });

  it('DELETE /tasks/bulk is reachable (not shadowed by tasks/:uuid) (C1)', async () => {
    const t1 = await tasks.create({ projectUuid: project.uuid, title: 'BH-del-1' });
    const t2 = await tasks.create({ projectUuid: project.uuid, title: 'BH-del-2' });

    const res = await request(app.getHttpServer())
      .delete('/tasks/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({ uuids: [t1.uuid, t2.uuid] });

    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.removed).toBe(2);
    const rows = await ds.getRepository(Task).find({
      where: [{ id: t1.id }, { id: t2.id }],
      withDeleted: true,
    });
    for (const t of rows) expect(t.deletedAt).not.toBeNull();
  });

  it('POST /tasks/bulk/move is reachable (not shadowed by tasks/:uuid/move) (C1)', async () => {
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'BH-parent', type: TaskType.Epic });
    const child = await tasks.create({ projectUuid: project.uuid, title: 'BH-child' });

    const res = await request(app.getHttpServer())
      .post('/tasks/bulk/move')
      .set('Authorization', `Bearer ${token}`)
      .send({ uuids: [child.uuid], parentTaskUuid: parent.uuid });

    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.moved).toBe(1);
    const moved = await ds.getRepository(Task).findOneByOrFail({ id: child.id });
    expect(moved.parentTaskId).toBe(parent.id);
  });
});

describe('Lifecycle override', () => {
  it('lets only roles with Manage workflows override enforced connections', async () => {
    const { user: owner, ws, project } = await seedProjectWithUser('ovr');
    const member = await users.create({ email: uniqueEmail('ovr-member'), firstName: 'Mem', lastName: 'Ber' });
    await workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Member });
    const admin = await users.create({ email: uniqueEmail('ovr-admin'), firstName: 'Ad', lastName: 'Min' });
    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });
    await ds.getRepository(Workflow).update({ workspaceId: (await ds.getRepository(Workspace).findOneByOrFail({ uuid: ws.uuid })).id }, { enforceConnections: true });
    const task = await tasks.create({ projectUuid: project.uuid, title: 'Override me' });
    const rows = await ds.getRepository(TaskLifecycleStep).find({
      where: { taskId: (await ds.getRepository(Task).findOneByOrFail({ uuid: task.uuid })).id },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    const first = rows[0].workflowStep.uuid;
    const far = rows[rows.length - 1].workflowStep.uuid;
    const ownerToken = (await mintTestToken(app, owner.email)).token;
    const memberToken = (await mintTestToken(app, member.email)).token;
    const adminToken = (await mintTestToken(app, admin.email)).token;
    const transition = (token: string, toStep: string, override: boolean) =>
      request(app.getHttpServer())
        .post(`/tasks/${task.uuid}/lifecycle/transition`)
        .set('Authorization', `Bearer ${token}`)
        .send({ toStep, override });

    expect((await transition(memberToken, far, false)).status).toBe(403);
    expect((await transition(memberToken, far, true)).status).toBe(403);

    await app.get(PermissionsService).updateMatrix(ws.uuid, [
      { role: WorkspaceRole.Admin, permissionKey: PermissionKey.WorkflowsManage, enabled: false },
      { role: WorkspaceRole.Member, permissionKey: PermissionKey.WorkflowsManage, enabled: true },
    ]);
    expect((await transition(adminToken, far, true)).status).toBe(403);
    expect((await transition(memberToken, far, true)).status).toBeLessThan(300);
    expect((await transition(ownerToken, first, true)).status).toBeLessThan(300);
  });
});
