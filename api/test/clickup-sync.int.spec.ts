import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ClickupSyncModule } from '@/apps/clickup-sync/clickup-sync.module';
import { ClickupSyncService } from '@/apps/clickup-sync/clickup-sync.service';
import { ClickupSyncRunnerService } from '@/apps/clickup-sync/clickup-sync-runner.service';
import {
  ClickupApiClient,
  CuComment,
  CuList,
  CuTask,
  CuTimeEntry,
} from '@/apps/clickup-sync/clickup-api.client';
import { ClickupApiError } from '@/apps/clickup-sync/clickup-api.client';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ClickupSyncRun } from '@/data-service/entities/clickup-sync/clickup-sync-run.entity';
import { ClickupSyncConflict } from '@/data-service/entities/clickup-sync/clickup-sync-conflict.entity';
import {
  ClickupConflictResolution,
  ClickupSyncRunStatus,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';

class FakeClickupApi {
  teams = [{ id: 'team1', name: 'Acme' }];
  lists: Record<string, CuList> = {};
  tasks: Record<string, CuTask[]> = {};
  comments: Record<string, CuComment[]> = {};
  timeEntries: Record<string, CuTimeEntry[]> = {};

  async getAuthorizedTeams(token: string) {
    if (token === 'bad-token') throw new ClickupApiError('401', 401);
    return this.teams;
  }
  async getTaskTimeEntries(_t: string, _team: string, taskId: string) {
    return this.timeEntries[taskId] ?? [];
  }
  async getSpaces() {
    return [{ id: 's1', name: 'Space' }];
  }
  async getFolders() {
    return [];
  }
  async getFolderlessLists() {
    return [{ id: 'L1', name: 'Sprint' }];
  }
  async getList(_t: string, id: string) {
    return this.lists[id];
  }
  async getTasksUpdatedSince(_t: string, id: string, since?: Date) {
    return (this.tasks[id] ?? []).filter(
      (x) => !since || Number(x.date_updated ?? 0) > since.getTime(),
    );
  }
  async getAllTaskIds(_t: string, id: string) {
    return new Set((this.tasks[id] ?? []).map((x) => x.id));
  }
  async getTaskComments(_t: string, taskId: string) {
    return this.comments[taskId] ?? [];
  }
}

const LIST: CuList = {
  id: 'L1',
  name: 'Sprint',
  statuses: [
    { status: 'to do', type: 'open' },
    { status: 'in progress', type: 'custom' },
    { status: 'blocked', type: 'custom' },
    { status: 'complete', type: 'done' },
  ],
};

function cuTask(partial: Partial<CuTask> & { id: string; name: string }): CuTask {
  return {
    description: null,
    status: { status: 'to do', type: 'open' },
    priority: null,
    assignees: [],
    parent: null,
    start_date: null,
    due_date: null,
    time_estimate: null,
    date_updated: String(Date.now()),
    ...partial,
  };
}

describe('ClickUp live sync (integration)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let fake: FakeClickupApi;
  let sync: ClickupSyncService;
  let runner: ClickupSyncRunnerService;
  let workspaceId: number;
  let memberUuid: string;

  async function runSync(): Promise<ClickupSyncRun> {
    return runner.triggerSync(workspaceId, { wait: true });
  }

  beforeAll(async () => {
    fake = new FakeClickupApi();
    app = await createTestApp({
      extraImports: [ClickupSyncModule],
      overrides: (b) => b.overrideProvider(ClickupApiClient).useValue(fake),
    });
    ds = app.get(DataSource);
    sync = app.get(ClickupSyncService);
    runner = app.get(ClickupSyncRunnerService);

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const owner = await users.create({
      email: 'cusync-owner@test.local',
      firstName: 'Olive',
      lastName: 'Owner',
    });
    const member = await users.create({
      email: 'cusync-member@test.local',
      firstName: 'Mia',
      lastName: 'Member',
    });
    memberUuid = member.uuid;
    const ws = await workspaces.create({
      name: 'CU Sync WS',
      ownerUuid: owner.uuid,
    } as Parameters<WorkspacesService['create']>[0]);
    const wsRow = await ds.getRepository(Workspace).findOneByOrFail({ uuid: ws.uuid });
    workspaceId = wsRow.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects a bad token, accepts a good one without echoing it', async () => {
    await expect(sync.saveIntegration(workspaceId, 'bad-token')).rejects.toThrow(
      'ClickUp rejected the API token',
    );
    const status = await sync.saveIntegration(workspaceId, 'good-token');
    expect(status).toMatchObject({ connected: true, clickupTeamName: 'Acme' });
    expect(JSON.stringify(status)).not.toContain('good-token');
  });

  it('creates a mapping with an auto-created project', async () => {
    fake.lists.L1 = LIST;
    const mapping = await sync.createMapping(workspaceId, {
      clickupListId: 'L1',
      clickupListName: 'Sprint',
    });
    expect(mapping.projectName).toBe('Sprint');
    await expect(
      sync.createMapping(workspaceId, { clickupListId: 'L1', clickupListName: 'Sprint' }),
    ).rejects.toThrow('already mapped');
  });

  it('first sync creates tasks with mapped status, priority, dates, estimate, assignee', async () => {
    fake.tasks.L1 = [
      cuTask({
        id: 'cu-1',
        name: 'Open task',
        status: { status: 'to do', type: 'open' },
        priority: { priority: 'high' },
        due_date: '1717200000000',
        time_estimate: 5400000,
        assignees: [{ id: 11, email: 'cusync-member@test.local' }],
      }),
      cuTask({ id: 'cu-2', name: 'Active task', status: { status: 'in progress', type: 'custom' } }),
      cuTask({ id: 'cu-3', name: 'Done task', status: { status: 'complete', type: 'done' } }),
      cuTask({ id: 'cu-sub', name: 'Subtask', parent: 'cu-2' }),
    ];
    const run = await runSync();
    expect(run.status).toBe(ClickupSyncRunStatus.Completed);
    expect(run.stats?.created).toBe(4);
    expect(run.stats?.errors).toEqual([]);

    const tasks = ds.getRepository(Task);
    const t1 = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-1' });
    expect(t1.overallStatus).toBe(TaskOverallStatus.Todo);
    expect(t1.priority).toBe(TaskPriority.High);
    expect(t1.estimatedTotalMinutes).toBe(90);
    expect(t1.dueDate).not.toBeNull();
    expect(t1.assigneeId).not.toBeNull();

    const t2 = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-2' });
    expect(t2.overallStatus).toBe(TaskOverallStatus.Active);
    const t3 = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-3' });
    expect(t3.overallStatus).toBe(TaskOverallStatus.Done);
    const sub = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-sub' });
    expect(sub.parentTaskId).toBe(t2.id);
  });

  it('status override beats the type heuristic', async () => {
    const mappings = await sync.listMappings(workspaceId);
    await sync.updateMapping(workspaceId, mappings[0].uuid, {
      statusOverrides: { Blocked: 'TODO' },
    });
    fake.tasks.L1.push(
      cuTask({ id: 'cu-blocked', name: 'Blocked task', status: { status: 'blocked', type: 'custom' } }),
    );
    const run = await runSync();
    expect(run.stats?.created).toBe(1);
    const t = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-blocked' });
    expect(t.overallStatus).toBe(TaskOverallStatus.Todo);
  });

  it('incremental sync only touches tasks updated since lastSyncAt', async () => {
    const future = String(Date.now() + 60_000);
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-2' ? { ...t, name: 'Active task renamed', date_updated: future } : t,
    );
    const run = await runSync();
    expect(run.stats?.updated).toBe(1);
    expect(run.stats?.created).toBe(0);
    const t2 = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-2' });
    expect(t2.title).toBe('Active task renamed');
  });

  it('flags a conflict when both sides changed, and KEEP_FLOW sticks', async () => {
    const tasks = ds.getRepository(Task);
    const t1 = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-1' });
    t1.title = 'Edited in Flow';
    await tasks.save(t1);

    const future = String(Date.now() + 120_000);
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-1' ? { ...t, name: 'Edited in ClickUp', date_updated: future } : t,
    );
    let run = await runSync();
    expect(run.stats?.conflicts).toBe(1);

    const after = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-1' });
    expect(after.title).toBe('Edited in Flow'); // untouched

    const conflicts = await runner.listConflicts(workspaceId);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].fieldDiffs.map((d) => d.field)).toContain('title');

    await runner.resolveConflict(workspaceId, conflicts[0].uuid, 'KEEP_FLOW', memberUuid);
    expect(await runner.listConflicts(workspaceId)).toHaveLength(0);

    // ClickUp task not updated again → not re-fetched → kept Flow title survives.
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-1' ? { ...t, date_updated: '1000' } : t,
    );
    run = await runSync();
    expect(run.stats?.conflicts).toBe(0);
    const final = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-1' });
    expect(final.title).toBe('Edited in Flow');
  });

  it('TAKE_CLICKUP applies the ClickUp snapshot', async () => {
    const tasks = ds.getRepository(Task);
    const t2before = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-2' });
    t2before.title = 'Flow rename 2';
    await tasks.save(t2before);
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-2'
        ? { ...t, name: 'ClickUp rename 2', date_updated: String(Date.now() + 180_000) }
        : t,
    );
    const run = await runSync();
    expect(run.stats?.conflicts).toBe(1);

    const conflicts = await runner.listConflicts(workspaceId);
    expect(conflicts).toHaveLength(1);
    await runner.resolveConflict(workspaceId, conflicts[0].uuid, 'TAKE_CLICKUP', memberUuid);
    const t2 = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-2' });
    expect(t2.title).toBe('ClickUp rename 2');
    const resolved = await ds
      .getRepository(ClickupSyncConflict)
      .findBy({ resolution: ClickupConflictResolution.TookClickup });
    expect(resolved.length).toBeGreaterThan(0);
  });

  it('syncs comments deduped by external id', async () => {
    fake.comments['cu-3'] = [
      { id: 'cm-1', comment_text: 'First comment', user: { email: 'cusync-member@test.local' } },
      { id: 'cm-2', comment_text: 'Second comment' },
    ];
    const future = String(Date.now() + 240_000);
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-3' ? { ...t, date_updated: future } : t,
    );
    let run = await runSync();
    expect(run.stats?.comments).toBe(2);

    // Re-sync the same task: no duplicate comments.
    fake.tasks.L1 = fake.tasks.L1.map((t) =>
      t.id === 'cu-3' ? { ...t, date_updated: String(Date.now() + 300_000) } : t,
    );
    run = await runSync();
    expect(run.stats?.comments).toBe(0);
    const t3 = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-3' });
    expect(await ds.getRepository(TaskComment).countBy({ taskId: t3.id })).toBe(2);
  });

  it('deletion sweep cancels tasks gone from ClickUp', async () => {
    fake.tasks.L1 = fake.tasks.L1.filter((t) => t.id !== 'cu-blocked');
    const run = await runSync();
    expect(run.stats?.cancelled).toBe(1);
    const t = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-blocked' });
    expect(t.overallStatus).toBe(TaskOverallStatus.Cancelled);
  });

  it('rejects a second trigger while a run is RUNNING', async () => {
    const runs = ds.getRepository(ClickupSyncRun);
    const integrationId = (await runs.find({ take: 1 }))[0].integrationId;
    const stuck = await runs.save(
      runs.create({ integrationId, status: ClickupSyncRunStatus.Running, startedAt: new Date() }),
    );
    await expect(runner.triggerSync(workspaceId)).rejects.toThrow('already running');
    await runs.remove(stuck);
  });
});

describe('ClickUp sync — field fidelity (integration)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let fake: FakeClickupApi;
  let sync: ClickupSyncService;
  let runner: ClickupSyncRunnerService;
  let workspaceId: number;

  async function runSync(): Promise<ClickupSyncRun> {
    return runner.triggerSync(workspaceId, { wait: true });
  }

  beforeAll(async () => {
    fake = new FakeClickupApi();
    app = await createTestApp({
      extraImports: [ClickupSyncModule],
      overrides: (b) => b.overrideProvider(ClickupApiClient).useValue(fake),
    });
    ds = app.get(DataSource);
    sync = app.get(ClickupSyncService);
    runner = app.get(ClickupSyncRunnerService);

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const owner = await users.create({
      email: 'fidelity-owner@test.local',
      firstName: 'Fi',
      lastName: 'Owner',
    });
    const ws = await workspaces.create({
      name: 'Fidelity WS',
      ownerUuid: owner.uuid,
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceId = (await ds.getRepository(Workspace).findOneByOrFail({ uuid: ws.uuid })).id;

    fake.lists.F1 = { id: 'F1', name: 'Globex', statuses: LIST.statuses };
    await sync.saveIntegration(workspaceId, 'good-token');
    await sync.createMapping(workspaceId, { clickupListId: 'F1', clickupListName: 'Globex' });
  });

  afterAll(async () => {
    await app.close();
  });

  it('provisions non-Flow users, sets creator, type, description and custom fields', async () => {
    fake.tasks.F1 = [
      cuTask({
        id: 'f-parent',
        name: 'Globex Website Translation',
        description: '  Localize the marketing site  ',
        creator: { id: 900, email: 'creator@globex.test', username: 'Cathy Creator' },
        assignees: [{ id: 901, email: 'sam@globex.test', username: 'Sam Rivera' }],
        custom_fields: [
          { id: 'c1', name: 'Stage', type: 'drop_down', value: 1, type_config: { options: [{ id: 'o0', name: 'Spec', orderindex: 0 }, { id: 'o1', name: 'Build', orderindex: 1 }] } },
          { id: 'c2', name: 'Effort', type: 'number', value: 8 },
          { id: 'c3', name: 'Empty', type: 'short_text', value: '' },
        ],
      }),
      cuTask({ id: 'f-design', name: '[Design] Globex Website Translation', parent: 'f-parent' }),
      cuTask({ id: 'f-bug', name: 'RTL layout bug', parent: 'f-parent' }),
    ];

    const run = await runSync();
    expect(run.status).toBe(ClickupSyncRunStatus.Completed);
    expect(run.stats?.created).toBe(3);
    expect(run.stats?.usersProvisioned).toBe(2);
    expect(run.stats?.errors).toEqual([]);

    const tasks = ds.getRepository(Task);
    const parent = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'f-parent' });
    expect(parent.description).toBe('Localize the marketing site'); // trimmed
    expect(parent.type).toBe(TaskType.Epic); // has children
    expect(parent.assigneeId).not.toBeNull();
    expect(parent.creatorId).not.toBeNull();
    expect(parent.externalCustomFields).toEqual([
      { name: 'Stage', value: 'Build' },
      { name: 'Effort', value: '8' },
    ]);

    const design = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'f-design' });
    expect(design.type).toBe(TaskType.Task);
    const bug = await tasks.findOneByOrFail({ externalSource: 'clickup', externalId: 'f-bug' });
    expect(bug.type).toBe(TaskType.Bug);

    // Provisioned users are inactive stubs tagged to clickup.
    const creator = await ds.getRepository(User).findOneByOrFail({ email: 'creator@globex.test' });
    expect(creator.isActive).toBe(false);
    expect(creator.externalSource).toBe('clickup');
  });

  it('imports time entries and dedupes them on re-sync', async () => {
    fake.timeEntries['f-design'] = [
      { id: 'te-1', user: { id: 901, email: 'sam@globex.test' }, start: '1717200000000', end: '1717205400000', duration: '5400000', description: 'Design work' },
    ];
    const future = String(Date.now() + 60_000);
    fake.tasks.F1 = fake.tasks.F1.map((t) => (t.id === 'f-design' ? { ...t, date_updated: future } : t));

    let run = await runSync();
    expect(run.stats?.timeEntries).toBe(1);

    const design = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'f-design' });
    const entries = await ds.getRepository(TimeEntry).findBy({ taskId: design.id });
    expect(entries).toHaveLength(1);
    expect(entries[0].durationMinutes).toBe(90);

    // Re-sync: same entry id → no duplicate.
    fake.tasks.F1 = fake.tasks.F1.map((t) =>
      t.id === 'f-design' ? { ...t, date_updated: String(Date.now() + 120_000) } : t,
    );
    run = await runSync();
    expect(run.stats?.timeEntries).toBe(0);
    expect(await ds.getRepository(TimeEntry).countBy({ taskId: design.id })).toBe(1);
  });

  it('refreshes custom fields even when no snapshot field changed', async () => {
    const future = String(Date.now() + 180_000);
    fake.tasks.F1 = fake.tasks.F1.map((t) =>
      t.id === 'f-parent'
        ? {
            ...t,
            date_updated: future,
            custom_fields: [{ id: 'c1', name: 'Stage', type: 'drop_down', value: 0, type_config: { options: [{ id: 'o0', name: 'Spec', orderindex: 0 }, { id: 'o1', name: 'Build', orderindex: 1 }] } }],
          }
        : t,
    );
    await runSync();
    const parent = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'f-parent' });
    expect(parent.externalCustomFields).toEqual([{ name: 'Stage', value: 'Spec' }]);
  });

  it('keeps all ClickUp assignees in allAssigneeIds (primary + co-assignees)', async () => {
    fake.tasks.F1 = [
      ...fake.tasks.F1,
      cuTask({
        id: 'f-multi',
        name: 'Globex ERP Meeting',
        date_updated: String(Date.now() + 240_000),
        assignees: [
          { id: 950, email: 'lead@globex.test', username: 'Team Lead' },
          { id: 951, email: 'eng@globex.test', username: 'Engineer' },
          { id: 952, email: 'pm@globex.test', username: 'Product' },
        ],
      }),
    ];
    const run = await runSync();
    expect(run.stats?.created).toBe(1);

    const userRepo = ds.getRepository(User);
    const task = await ds
      .getRepository(Task)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'f-multi' });

    const lead = await userRepo.findOneByOrFail({ email: 'lead@globex.test' });
    const eng = await userRepo.findOneByOrFail({ email: 'eng@globex.test' });
    const pm = await userRepo.findOneByOrFail({ email: 'pm@globex.test' });

    expect(task.assigneeId).toBe(lead.id); // primary = first ClickUp assignee
    expect((task.allAssigneeIds ?? []).map(Number).sort()).toEqual(
      [lead.id, eng.id, pm.id].sort(),
    );
  });
});
