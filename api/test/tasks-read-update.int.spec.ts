import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';
import { DataSource } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let ds: DataSource;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seedProject(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const key = prefix.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3);
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: defaultSpace.uuid,
    name: `${prefix} Project`,
    key: `${key}${counter % 100}`,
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

describe('Tasks — Read', () => {
  it('findHydrated returns the created task', async () => {
    const { project } = await seedProject('fh');
    const created = await tasks.create({
      projectUuid: project.uuid,
      title: 'Hydrated',
    });
    const found = await tasks.findHydrated(created.uuid, undefined);
    expect(found.title).toBe('Hydrated');
    expect(found.uuid).toBe(created.uuid);
  });

  it('findHydrated throws NotFound on unknown uuid', async () => {
    await expect(
      tasks.findHydrated('00000000-0000-0000-0000-000000000000', undefined),
    ).rejects.toThrow();
  });

  it('listForProject filters by priority', async () => {
    const { project } = await seedProject('prio');
    await tasks.create({ projectUuid: project.uuid, title: 'Low', priority: TaskPriority.Low });
    await tasks.create({ projectUuid: project.uuid, title: 'High', priority: TaskPriority.High });

    const result = await tasks.listForProject(project.uuid, {
      priority: TaskPriority.High,
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    } as Parameters<TasksService['listForProject']>[1]);

    expect(result.items.length).toBe(1);
    expect(result.items[0].title).toBe('High');
  });

  it('listForProject filters by type', async () => {
    const { project } = await seedProject('typ');
    await tasks.create({ projectUuid: project.uuid, title: 'A task', type: TaskType.Task });
    await tasks.create({ projectUuid: project.uuid, title: 'An epic', type: TaskType.Epic });

    const result = await tasks.listForProject(project.uuid, {
      type: TaskType.Epic,
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    } as Parameters<TasksService['listForProject']>[1]);

    expect(result.items.every((t) => t.type === TaskType.Epic)).toBe(true);
  });

  it('listForProject with topLevelOnly excludes subtasks', async () => {
    const { project } = await seedProject('tlo');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'Parent epic', type: TaskType.Epic });
    await tasks.create({ projectUuid: project.uuid, title: 'Child A', parentTaskUuid: parent.uuid });
    await tasks.create({ projectUuid: project.uuid, title: 'Child B', parentTaskUuid: parent.uuid });
    await tasks.create({ projectUuid: project.uuid, title: 'Sibling top-level' });

    const flat = await tasks.listForProject(project.uuid, {
      page: 1, pageSize: 20, skip: 0, take: 20,
    } as Parameters<TasksService['listForProject']>[1]);
    expect(flat.items).toHaveLength(4);

    const topOnly = await tasks.listForProject(project.uuid, {
      topLevelOnly: true,
      page: 1, pageSize: 20, skip: 0, take: 20,
    } as Parameters<TasksService['listForProject']>[1]);
    expect(topOnly.items).toHaveLength(2);
    expect(topOnly.items.map((t) => t.title).sort()).toEqual(['Parent epic', 'Sibling top-level']);
  });

  it('listForWorkspace returns tasks across every project in the workspace', async () => {
    const { user, ws } = await seedProject('ws-scope');
    const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
    const space = wsSpaces.items[0];
    const p1 = await projects.create({
      workspaceUuid: ws.uuid, spaceUuid: space.uuid, name: 'P1', key: `WSA${counter}`,
    });
    const p2 = await projects.create({
      workspaceUuid: ws.uuid, spaceUuid: space.uuid, name: 'P2', key: `WSB${counter}`,
    });
    await tasks.create({ projectUuid: p1.uuid, title: 'p1-a' });
    await tasks.create({ projectUuid: p1.uuid, title: 'p1-b' });
    await tasks.create({ projectUuid: p2.uuid, title: 'p2-a' });

    const all = await tasks.listForWorkspace(ws.uuid, {
      page: 1, pageSize: 50, skip: 0, take: 50,
    } as Parameters<TasksService['listForWorkspace']>[1]);
    const titles = all.items.map((t) => t.title).sort();
    expect(titles).toEqual(['p1-a', 'p1-b', 'p2-a']);

    const onlyP2 = await tasks.listForWorkspace(ws.uuid, {
      projectUuid: p2.uuid, page: 1, pageSize: 50, skip: 0, take: 50,
    } as Parameters<TasksService['listForWorkspace']>[1]);
    expect(onlyP2.items.map((t) => t.title)).toEqual(['p2-a']);

    // Other workspaces must be invisible from this workspace's scope
    const other = await seedProject('other-ws');
    await tasks.create({ projectUuid: other.project.uuid, title: 'other' });
    const stillThree = await tasks.listForWorkspace(ws.uuid, {
      page: 1, pageSize: 50, skip: 0, take: 50,
    } as Parameters<TasksService['listForWorkspace']>[1]);
    expect(stillThree.items.map((t) => t.title).sort()).toEqual(['p1-a', 'p1-b', 'p2-a']);
    void user;
  });

  it('globalSearch finds by title substring', async () => {
    const { project, ws } = await seedProject('gs');
    await tasks.create({ projectUuid: project.uuid, title: 'Eagles nest flight' });
    await tasks.create({ projectUuid: project.uuid, title: 'Unrelated' });
    const results = await tasks.globalSearch('Eagles', ws.id);
    expect(results.tasks.some((r) => r.title?.includes('Eagles'))).toBe(true);
  });

  it('listSubtasks returns [] for task with no subtasks', async () => {
    const { project } = await seedProject('sub');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'Parent' });
    expect(await tasks.listSubtasks(parent.uuid, undefined)).toEqual([]);
  });

  it('listForProject filters by isBlocked when a predecessor is open', async () => {
    const { project } = await seedProject('blocked');
    const blocker = await tasks.create({ projectUuid: project.uuid, title: 'Blocker open' });
    const blocked = await tasks.create({ projectUuid: project.uuid, title: 'Blocked task' });
    await tasks.create({ projectUuid: project.uuid, title: 'Free task' });
    await tasks.addDependency(blocker.uuid, { successorUuid: blocked.uuid });

    const onlyBlocked = await tasks.listForProject(project.uuid, {
      isBlocked: true,
      page: 1, pageSize: 20, skip: 0, take: 20,
    } as Parameters<TasksService['listForProject']>[1]);
    expect(onlyBlocked.items.map((t) => t.title).sort()).toEqual(['Blocked task']);

    // Closing the blocker drops the task out of the "blocked" filter.
    await tasks.update(blocker.uuid, { overallStatus: TaskOverallStatus.Done } as any);
    const recheck = await tasks.listForProject(project.uuid, {
      isBlocked: true,
      page: 1, pageSize: 20, skip: 0, take: 20,
    } as Parameters<TasksService['listForProject']>[1]);
    expect(recheck.items).toHaveLength(0);
  });
});

describe('Tasks — Preset counts', () => {
  it('presetCountsForProject returns five counts and matches the underlying filters', async () => {
    const { user, project } = await seedProject('pc');
    const today = new Date();
    const overdueDate = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    await tasks.create({ projectUuid: project.uuid, title: 'My open A', assigneeUuid: user.uuid });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'Overdue mine', assigneeUuid: user.uuid });
    await tasks.update(b.uuid, { dueDate: overdueDate } as any);
    await tasks.create({ projectUuid: project.uuid, title: 'Free, not mine' });

    const counts = await tasks.presetCountsForProject(project.uuid, user.uuid);
    expect(counts.myOpen).toBe(2);
    expect(counts.overdue).toBe(1);
    // Recently updated includes everything we just touched.
    expect(counts.recentlyUpdated).toBeGreaterThanOrEqual(3);
    expect(counts.blocked).toBe(0);
    expect(counts.inReview).toBe(0);
  });

  it('presetCountsForProject "blocked" reflects predecessor open state', async () => {
    const { user, project } = await seedProject('pc-blocked');
    const blocker = await tasks.create({ projectUuid: project.uuid, title: 'Blocker' });
    const blocked = await tasks.create({ projectUuid: project.uuid, title: 'Blocked' });
    await tasks.addDependency(blocker.uuid, { successorUuid: blocked.uuid });

    let counts = await tasks.presetCountsForProject(project.uuid, user.uuid);
    expect(counts.blocked).toBe(1);

    await tasks.update(blocker.uuid, { overallStatus: TaskOverallStatus.Done } as any);
    counts = await tasks.presetCountsForProject(project.uuid, user.uuid);
    expect(counts.blocked).toBe(0);
  });

  it('presetCountsForWorkspace aggregates across projects in the workspace', async () => {
    const { user, ws } = await seedProject('pc-ws');
    const wsSpaces = await spaces.listForWorkspace(ws.uuid, {
      page: 1, pageSize: 10, skip: 0, take: 10,
    });
    const space = wsSpaces.items[0];
    const p1 = await projects.create({
      workspaceUuid: ws.uuid, spaceUuid: space.uuid, name: 'P1', key: `PCA${counter}`,
    });
    const p2 = await projects.create({
      workspaceUuid: ws.uuid, spaceUuid: space.uuid, name: 'P2', key: `PCB${counter}`,
    });
    await tasks.create({ projectUuid: p1.uuid, title: 'mine 1', assigneeUuid: user.uuid });
    await tasks.create({ projectUuid: p2.uuid, title: 'mine 2', assigneeUuid: user.uuid });

    const counts = await tasks.presetCountsForWorkspace(ws.uuid, user.uuid);
    expect(counts.myOpen).toBeGreaterThanOrEqual(2);
  });
});

describe('Tasks — Update', () => {
  it('updates title and priority', async () => {
    const { project } = await seedProject('up');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'Before' });
    const updated = await tasks.update(task.uuid, {
      title: 'After',
      priority: TaskPriority.Urgent,
    });
    expect(updated.title).toBe('After');
    expect(updated.priority).toBe(TaskPriority.Urgent);
  });

  it('updates description', async () => {
    const { project } = await seedProject('desc');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'desc task' });
    const updated = await tasks.update(task.uuid, { description: 'Body text' });
    expect(updated.description).toBe('Body text');
  });

  it('rejects update for unknown uuid', async () => {
    await expect(
      tasks.update('00000000-0000-0000-0000-000000000000', { title: 'x' }),
    ).rejects.toThrow();
  });
});

describe('Tasks — Delete', () => {
  it('removes a task', async () => {
    const { project } = await seedProject('del');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'to delete' });
    await tasks.remove(task.uuid);
    await expect(tasks.findHydrated(task.uuid, undefined)).rejects.toThrow();
  });

  it('bulkRemove soft-deletes each task in the list', async () => {
    const { project } = await seedProject('bulkdel');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    const count = await tasks.bulkRemove([a.uuid, b.uuid]);
    expect(count).toBe(2);
    await expect(tasks.findHydrated(a.uuid, undefined)).rejects.toThrow();
    await expect(tasks.findHydrated(b.uuid, undefined)).rejects.toThrow();
  });
});

describe('Tasks — Bulk move + permanent delete', () => {
  it('bulkMove reparents every uuid under the target', async () => {
    const { project } = await seedProject('bm1');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'parent' });
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    const count = await tasks.bulkMove({ uuids: [a.uuid, b.uuid], parentTaskUuid: parent.uuid });
    expect(count).toBe(2);
    const children = await tasks.listSubtasks(parent.uuid, undefined);
    expect(children.map((c) => c.uuid).sort()).toEqual([a.uuid, b.uuid].sort());
  });

  it('bulkMove with parentTaskUuid=null promotes all to top level', async () => {
    const { project } = await seedProject('bm2');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'parent' });
    const child = await tasks.create({
      projectUuid: project.uuid,
      title: 'child',
      parentTaskUuid: parent.uuid,
    });
    await tasks.bulkMove({ uuids: [child.uuid], parentTaskUuid: null });
    const refetched = await tasks.findHydrated(child.uuid, undefined);
    expect((refetched as { parentTaskId?: number | null }).parentTaskId ?? null).toBeNull();
  });

  it('bulkUpdate rolls back earlier writes when a later task in the batch fails', async () => {
    const { project } = await seedProject('bua');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    // Patch is valid for A (reparent under B) but B cannot be its own parent,
    // so the second iteration fails after A has already been written.
    await expect(
      tasks.bulkUpdate({
        uuids: [a.uuid, b.uuid],
        patch: { title: 'patched', parentTaskUuid: b.uuid },
      }),
    ).rejects.toThrow(/own parent/i);
    const aRow = await ds.getRepository(Task).findOneOrFail({ where: { uuid: a.uuid } });
    expect(aRow.title).toBe('A');
    expect(aRow.parentTaskId ?? null).toBeNull();
  });

  it('bulkMove rolls back earlier reparents when a later task in the batch fails', async () => {
    const { project } = await seedProject('bma');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    await expect(
      tasks.bulkMove({ uuids: [a.uuid, b.uuid], parentTaskUuid: b.uuid }),
    ).rejects.toThrow(/own parent/i);
    const aRow = await ds.getRepository(Task).findOneOrFail({ where: { uuid: a.uuid } });
    expect(aRow.parentTaskId ?? null).toBeNull();
  });

  it('removePermanently hard-deletes a soft-deleted task; row cannot be restored', async () => {
    const { project } = await seedProject('pd1');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'gone' });
    await tasks.remove(a.uuid);
    await tasks.removePermanently(a.uuid);
    // restore now fails because the row is gone.
    await expect(tasks.restore(a.uuid)).rejects.toThrow();
  });

  it('removePermanently rejects a task that has not been soft-deleted', async () => {
    const { project } = await seedProject('pd2');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'alive' });
    await expect(tasks.removePermanently(a.uuid)).rejects.toThrow();
  });
});

describe('Tasks — Search + Trash/Restore', () => {
  it('globalSearch returns comment-body matches', async () => {
    const { project, ws } = await seedProject('srchc');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'hello' });
    await tasks.addComment(task.uuid, { content: 'unique-needle-string-abc' });
    const res = await tasks.globalSearch('unique-needle', ws.id);
    expect(res.comments.length).toBeGreaterThanOrEqual(1);
    expect(res.comments[0].taskUuid).toBe(task.uuid);
  });

  it('globalSearch resolves PRJ-N task keys', async () => {
    const { project, ws } = await seedProject('srchk');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'keyed' });
    const q = `${project.key}-${task.taskNumber}`;
    const res = await tasks.globalSearch(q, ws.id);
    const uuids = res.tasks.map((t) => t.uuid);
    expect(uuids).toContain(task.uuid);
  });

  it('listRecentlyDeleted only includes soft-deleted tasks', async () => {
    const { project } = await seedProject('trash1');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    await tasks.remove(a.uuid);
    const trash = await tasks.listRecentlyDeleted(project.uuid);
    expect(trash.map((t) => t.uuid)).toContain(a.uuid);
    expect(trash.map((t) => t.uuid)).not.toContain(b.uuid);
  });

  it('restore clears deletedAt and task reappears in findHydrated', async () => {
    const { project } = await seedProject('rest1');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'R' });
    await tasks.remove(a.uuid);
    await expect(tasks.findHydrated(a.uuid, undefined)).rejects.toThrow();
    await tasks.restore(a.uuid);
    const back = await tasks.findHydrated(a.uuid, undefined);
    expect(back).toBeTruthy();
  });
});

describe('Tasks — Relationships (typed kind)', () => {
  it('addRelationship defaults kind to RELATES_TO', async () => {
    const { project } = await seedProject('relk1');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    const rel = await tasks.addRelationship(a.uuid, { targetTaskUuid: b.uuid });
    expect(rel.kind).toBe('RELATES_TO');
  });

  it('DUPLICATES link is distinguishable from RELATES_TO in listRelationships', async () => {
    const { project } = await seedProject('relk2');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    const c = await tasks.create({ projectUuid: project.uuid, title: 'C' });
    await tasks.addRelationship(a.uuid, { targetTaskUuid: b.uuid, kind: 'RELATES_TO' });
    await tasks.addRelationship(a.uuid, { targetTaskUuid: c.uuid, kind: 'DUPLICATES' });
    const list = await tasks.listRelationships(a.uuid, undefined);
    const kinds = list.map((l) => l.kind).sort();
    expect(kinds).toEqual(['DUPLICATES', 'RELATES_TO']);
  });
});

describe('Tasks — Move (reorder + reparent)', () => {
  it('reparents and appends to target children in a single call', async () => {
    const { project } = await seedProject('mvrep');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'Parent' });
    const loose = await tasks.create({ projectUuid: project.uuid, title: 'Loose' });
    const moved = await tasks.move(loose.uuid, { parentTaskUuid: parent.uuid });
    const children = await tasks.listSubtasks(parent.uuid, undefined);
    expect(children.map((c) => c.uuid)).toContain(moved.uuid);
    const refetched = await tasks.findHydrated(moved.uuid, undefined);
    expect((refetched as { parentTaskId?: number | null }).parentTaskId).toBeTruthy();
  });

  it('unparents with parentTaskUuid = null', async () => {
    const { project } = await seedProject('mvun');
    const parent = await tasks.create({ projectUuid: project.uuid, title: 'Parent' });
    const child = await tasks.create({
      projectUuid: project.uuid,
      title: 'Child',
      parentTaskUuid: parent.uuid,
    });
    const promoted = await tasks.move(child.uuid, { parentTaskUuid: null });
    const refetched = await tasks.findHydrated(promoted.uuid, undefined);
    expect((refetched as { parentTaskId?: number | null }).parentTaskId ?? null).toBeNull();
  });

  it('rejects circular nest (nesting parent under its own descendant)', async () => {
    const { project } = await seedProject('mvcyc');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({
      projectUuid: project.uuid,
      title: 'B',
      parentTaskUuid: a.uuid,
    });
    await expect(
      tasks.move(a.uuid, { parentTaskUuid: b.uuid }),
    ).rejects.toThrow();
  });

  it('move without boardColumnUuid keeps the current column', async () => {
    const { project } = await seedProject('mvkeep');
    const a = await tasks.create({ projectUuid: project.uuid, title: 'A' });
    const b = await tasks.create({ projectUuid: project.uuid, title: 'B' });
    const before = await tasks.findHydrated(a.uuid, undefined);
    const beforeCol = (before as { boardColumnId?: number | null }).boardColumnId ?? null;
    const moved = await tasks.move(a.uuid, { afterUuid: b.uuid });
    expect(moved.boardColumnId).toBe(beforeCol);
  });
});

describe('Tasks — Lifecycle', () => {
  it('returns lifecycle steps for a TASK', async () => {
    const { project } = await seedProject('lc');
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'lc task',
      type: TaskType.Task,
    });
    const result = await tasks.getLifecycleSteps(task.uuid) as {
      phases: Array<{ steps: Array<{ workflowStepUuid: string; workflowStepName: string; workflowStep: { name: string } }> }>;
    };
    const allSteps = result.phases.flatMap(p => p.steps);
    expect(allSteps.length).toBeGreaterThan(0);
    expect(allSteps[0].workflowStep.name).toBeDefined();
    // Denormalized step name on the response — frontend uses this so the row
    // never falls back to displaying the raw UUID when the workflow tree
    // query lags or has drifted from the lifecycle's step references.
    for (const s of allSteps) {
      expect(s.workflowStepName).toBe(s.workflowStep.name);
      expect(s.workflowStepUuid).toBeTruthy();
    }
  });

  it('transitions to the next lifecycle step by step UUID and lands in TODO', async () => {
    const { project, ws } = await seedProject('tr');
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'tr task',
      type: TaskType.Task,
    });
    // The seeded default workflow wires every consecutive step with a forward
    // connection, so "Pending Design" is a decision-point gate (not a pure
    // pass-through) and the task parks ON the gate. The landed step is TODO
    // until the user explicitly starts it.
    const workflow = await ds.getRepository(Workflow).findOneOrFail({ where: { workspaceId: ws.id, isSystem: true } });
    const pendingDesignStep = await ds.getRepository(WorkflowStep).findOneOrFail({
      where: { workflowVersionId: workflow.currentVersionId!, name: 'Pending Design' },
    });
    const grouped = await tasks.transitionLifecycle(task.uuid, pendingDesignStep.uuid) as {
      currentStepUuid: string | null;
      phases: Array<{ steps: Array<{ status: string; workflowStepUuid: string; workflowStep: { name: string } }> }>;
    };
    const allSteps = grouped.phases.flatMap(p => p.steps);
    const current = allSteps.find((s) => s.workflowStepUuid === grouped.currentStepUuid);
    expect(current?.workflowStep.name).toBe('Pending Design');
    expect(current?.status).toBe('TODO');
  });

  it('getLifecycleLog returns array (may be empty until transitions happen)', async () => {
    const { project } = await seedProject('llog');
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'llog task',
      type: TaskType.Task,
    });
    const log = await tasks.getLifecycleLog(task.uuid);
    expect(Array.isArray(log)).toBe(true);
  });
});

describe('Tasks — Comments GET/PATCH/DELETE', () => {
  it('lists comments after adding one', async () => {
    const { user, project } = await seedProject('cmt');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'c task' });
    await tasks.addComment(task.uuid, { authorUuid: user.uuid, content: 'Hello world' });
    const list = await tasks.listComments(task.uuid);
    expect(list.length).toBeGreaterThan(0);
    expect(list[0].content).toBe('Hello world');
  });

  it('updates and deletes a comment', async () => {
    const { user, project } = await seedProject('cmt2');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'c2 task' });
    const c = await tasks.addComment(task.uuid, { authorUuid: user.uuid, content: 'orig' });
    const updated = await tasks.updateComment(c.uuid, { content: 'edited' }, user.uuid);
    expect(updated.content).toBe('edited');
    await tasks.removeComment(c.uuid);
    const listAfter = await tasks.listComments(task.uuid);
    expect(listAfter.find((x) => x.uuid === c.uuid)).toBeUndefined();
  });
});

describe('Tasks — Checklists/Relationships/Dependencies list endpoints', () => {
  it('listChecklists returns empty for brand new task', async () => {
    const { project } = await seedProject('chk');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'chk task' });
    const result = await tasks.listChecklists(task.uuid);
    expect(result).toEqual([]);
  });

  it('listRelationships returns empty for brand new task', async () => {
    const { project } = await seedProject('rel');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'rel task' });
    const result = await tasks.listRelationships(task.uuid, undefined);
    expect(result).toEqual([]);
  });

  it('listDependencies returns empty for brand new task', async () => {
    const { project } = await seedProject('dep');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'dep task' });
    const result = await tasks.listDependencies(task.uuid, undefined);
    expect(result).toEqual({ outgoing: [], incoming: [] });
  });

  it('listWatchers returns empty for brand new task', async () => {
    const { project } = await seedProject('wch');
    const task = await tasks.create({ projectUuid: project.uuid, title: 'wch task' });
    const result = await tasks.listWatchers(task.uuid);
    expect(result).toEqual([]);
  });
});
