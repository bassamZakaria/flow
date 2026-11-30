import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { WorkspaceClickupIntegration } from '@/data-service/entities/clickup-sync/workspace-clickup-integration.entity';
import { ClickupListMapping } from '@/data-service/entities/clickup-sync/clickup-list-mapping.entity';
import {
  ClickupSyncSnapshot,
  ClickupSyncState,
} from '@/data-service/entities/clickup-sync/clickup-sync-state.entity';
import {
  ClickupSyncRun,
  ClickupSyncRunStats,
} from '@/data-service/entities/clickup-sync/clickup-sync-run.entity';
import { ClickupSyncConflict } from '@/data-service/entities/clickup-sync/clickup-sync-conflict.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import {
  ActivityAction,
  ClickupConflictResolution,
  ClickupSyncRunStatus,
  TaskOverallStatus,
  TaskPriority,
} from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ActivityService } from '@/apps/activity/activity.service';
import { ClickupEntityWriterService } from './clickup-entity-writer.service';
import { ClickupApiClient, ClickupApiError, CuAssignee, CuTask } from './clickup-api.client';
import {
  deriveTaskType,
  diffSnapshots,
  mapClickupCustomFields,
  mapClickupPriority,
  mapClickupStatus,
  msToDate,
  msToMinutes,
  normalizeDescription,
} from './clickup-sync.utils';
import { ClickupSyncService } from './clickup-sync.service';

const SRC = 'clickup';

export interface ConflictView {
  uuid: string;
  taskUuid: string;
  taskTitle: string;
  fieldDiffs: ClickupSyncConflict['fieldDiffs'];
  resolution: ClickupConflictResolution;
  createdAt: Date;
}

function emptyStats(): ClickupSyncRunStats {
  return {
    created: 0,
    updated: 0,
    skipped: 0,
    conflicts: 0,
    cancelled: 0,
    comments: 0,
    timeEntries: 0,
    usersProvisioned: 0,
    unmatchedAssignees: 0,
    errors: [],
  };
}

@Injectable()
export class ClickupSyncRunnerService {
  private readonly logger = new Logger(ClickupSyncRunnerService.name);

  constructor(
    @InjectRepository(WorkspaceClickupIntegration)
    private readonly integrationRepo: Repository<WorkspaceClickupIntegration>,
    @InjectRepository(ClickupListMapping)
    private readonly mappingRepo: Repository<ClickupListMapping>,
    @InjectRepository(ClickupSyncState)
    private readonly stateRepo: Repository<ClickupSyncState>,
    @InjectRepository(ClickupSyncRun)
    private readonly runRepo: Repository<ClickupSyncRun>,
    @InjectRepository(ClickupSyncConflict)
    private readonly conflictRepo: Repository<ClickupSyncConflict>,
    @InjectRepository(Task)
    private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskComment)
    private readonly commentRepo: Repository<TaskComment>,
    @InjectRepository(TimeEntry)
    private readonly timeEntryRepo: Repository<TimeEntry>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly api: ClickupApiClient,
    private readonly writer: ClickupEntityWriterService,
    private readonly syncService: ClickupSyncService,
    private readonly activityService: ActivityService,
    private readonly dataSource: DataSource,
  ) {}

  // ------------------------------------------------------------------
  // Runs
  // ------------------------------------------------------------------

  async triggerSync(
    workspaceId: number,
    opts: { wait?: boolean } = {},
  ): Promise<ClickupSyncRun> {
    const integration = await this.syncService.requireIntegration(workspaceId);
    if (integration.authError) {
      ExceptionUtility.badRequest('ClickUp token is no longer valid — reconnect the integration');
    }
    const running = await this.runRepo.findOne({
      where: { integrationId: integration.id, status: ClickupSyncRunStatus.Running },
    });
    if (running) ExceptionUtility.conflict('A sync is already running');

    const run = await this.runRepo.save(
      this.runRepo.create({
        integrationId: integration.id,
        status: ClickupSyncRunStatus.Running,
        startedAt: new Date(),
      }),
    );
    if (opts.wait) {
      await this.executeRun(run.id);
      return this.runRepo.findOneOrFail({ where: { id: run.id } });
    }
    // Fire and forget — executeRun marks the run FAILED on error.
    void this.executeRun(run.id).catch((err) =>
      this.logger.error(`ClickUp sync run ${run.uuid} crashed: ${(err as Error).message}`),
    );
    return run;
  }

  /** Public so tests (and a future scheduler) can await a run deterministically. */
  async executeRun(runId: number): Promise<void> {
    const run = await this.runRepo.findOneOrFail({ where: { id: runId } });
    const integration = await this.integrationRepo.findOneOrFail({
      where: { id: run.integrationId },
    });
    const stats = emptyStats();
    try {
      const mappings = await this.mappingRepo.find({
        where: { integrationId: integration.id },
        relations: { project: true },
      });
      for (const mapping of mappings) {
        try {
          await this.syncMapping(integration, mapping, stats);
        } catch (err) {
          stats.errors.push({ message: `List "${mapping.clickupListName}": ${(err as Error).message}` });
          if (err instanceof ClickupApiError && err.status === 401) throw err;
        }
      }
      run.status = ClickupSyncRunStatus.Completed;
      run.finishedAt = new Date();
      run.stats = stats;
      await this.runRepo.save(run);
      // Advance to the run's *start* so anything modified mid-run is re-fetched next time.
      integration.lastSyncAt = run.startedAt;
      await this.integrationRepo.save(integration);
    } catch (err) {
      run.status = ClickupSyncRunStatus.Failed;
      run.finishedAt = new Date();
      run.stats = stats;
      run.error = (err as Error).message;
      await this.runRepo.save(run);
      if (err instanceof ClickupApiError && err.status === 401) {
        integration.authError = true;
        await this.integrationRepo.save(integration);
      }
    }
  }

  async listRuns(workspaceId: number, limit = 20): Promise<ClickupSyncRun[]> {
    const integration = await this.syncService.requireIntegration(workspaceId);
    return this.runRepo.find({
      where: { integrationId: integration.id },
      order: { id: 'DESC' },
      take: limit,
    });
  }

  async getRun(workspaceId: number, runUuid: string): Promise<ClickupSyncRun> {
    const integration = await this.syncService.requireIntegration(workspaceId);
    const run = await this.runRepo.findOne({
      where: { uuid: runUuid, integrationId: integration.id },
    });
    if (!run) ExceptionUtility.notFound('Sync run', runUuid);
    return run;
  }

  // ------------------------------------------------------------------
  // Conflicts
  // ------------------------------------------------------------------

  async listConflicts(
    workspaceId: number,
    resolution: ClickupConflictResolution = ClickupConflictResolution.Open,
  ): Promise<ConflictView[]> {
    const integration = await this.integrationRepo.findOne({ where: { workspaceId } });
    if (!integration) return [];
    const mappings = await this.mappingRepo.find({ where: { integrationId: integration.id } });
    if (!mappings.length) return [];
    const conflicts = await this.conflictRepo.find({
      where: {
        resolution,
        task: { projectId: In(mappings.map((m) => m.projectId)) },
      },
      relations: { task: true },
      order: { id: 'DESC' },
      take: 100,
    });
    return conflicts.map((c) => ({
      uuid: c.uuid,
      taskUuid: c.task.uuid,
      taskTitle: c.task.title,
      fieldDiffs: c.fieldDiffs,
      resolution: c.resolution,
      createdAt: c.createdAt,
    }));
  }

  async resolveConflict(
    workspaceId: number,
    conflictUuid: string,
    resolution: 'KEEP_FLOW' | 'TAKE_CLICKUP',
    actorUuid?: string,
  ): Promise<void> {
    await this.syncService.requireIntegration(workspaceId);
    const actor = actorUuid
      ? await this.userRepo.findOne({ where: { uuid: actorUuid } })
      : null;
    const actorId = actor?.id ?? null;
    const conflict = await this.conflictRepo.findOne({
      where: { uuid: conflictUuid, task: { project: { workspaceId } } },
      relations: { task: { assignee: true } },
    });
    if (!conflict) ExceptionUtility.notFound('Sync conflict', conflictUuid);
    if (conflict.resolution !== ClickupConflictResolution.Open) {
      ExceptionUtility.conflict('Conflict already resolved');
    }

    const task = conflict.task;
    const state = await this.stateRepo.findOne({ where: { taskId: task.id } });

    if (resolution === 'TAKE_CLICKUP') {
      const oldStatus = task.overallStatus;
      await this.applySnapshotToTask(task, conflict.clickupSnapshot);
      if (oldStatus !== task.overallStatus) {
        await this.logStatusChange(task, oldStatus, actorId);
      }
      if (state) state.snapshot = conflict.clickupSnapshot;
    } else if (state) {
      state.snapshot = await this.buildFlowSnapshot(task);
    }
    if (state) {
      state.lastSyncedAt = new Date();
      await this.stateRepo.save(state);
    }

    conflict.resolution =
      resolution === 'TAKE_CLICKUP'
        ? ClickupConflictResolution.TookClickup
        : ClickupConflictResolution.KeptFlow;
    conflict.resolvedById = actorId;
    conflict.resolvedAt = new Date();
    await this.conflictRepo.save(conflict);
  }

  // ------------------------------------------------------------------
  // Per-list sync
  // ------------------------------------------------------------------

  private async syncMapping(
    integration: WorkspaceClickupIntegration,
    mapping: ClickupListMapping,
    stats: ClickupSyncRunStats,
  ): Promise<void> {
    const token = integration.apiToken;
    const cuTasks = await this.api.getTasksUpdatedSince(
      token,
      mapping.clickupListId,
      integration.lastSyncAt ?? undefined,
    );

    // Provision Flow users for every ClickUp person referenced (assignees +
    // creators), so nothing is silently dropped for non-Flow members.
    const people = new Map<string, CuAssignee>();
    for (const cu of cuTasks) {
      for (const a of [...(cu.assignees ?? []), cu.creator]) {
        if (a?.email) people.set(a.email.toLowerCase(), a);
      }
    }
    const usersByEmail = await this.provisionUsersByEmail([...people.values()], stats);

    // Which tasks are parents of other synced tasks → drives EPIC typing.
    const parentIds = new Set<string>();
    for (const cu of cuTasks) if (cu.parent) parentIds.add(cu.parent);

    const touched: CuTask[] = [];
    for (const cu of cuTasks) {
      try {
        await this.syncOneTask(cu, mapping, usersByEmail, stats);
        // Re-fetched tasks may carry new comments, time entries, or custom-field
        // changes that don't move a snapshot field — refresh those for every one.
        touched.push(cu);
      } catch (err) {
        stats.errors.push({ clickupTaskId: cu.id, message: (err as Error).message });
      }
    }

    // Second pass: parent links (parents may have been created in any order).
    for (const cu of cuTasks) {
      if (!cu.parent) continue;
      const [child, parent] = await Promise.all([
        this.taskRepo.findOne({ where: { externalSource: SRC, externalId: cu.id } }),
        this.taskRepo.findOne({ where: { externalSource: SRC, externalId: cu.parent } }),
      ]);
      if (child && parent && child.parentTaskId !== parent.id) {
        child.parentTaskId = parent.id;
        await this.taskRepo.save(child);
      }
    }

    // Non-conflicting extras for each fetched task: task type, custom fields,
    // comments, time entries. These aren't snapshot fields so they always refresh.
    for (const cu of touched) {
      try {
        await this.applyTaskExtras(cu, parentIds, usersByEmail);
        stats.comments += await this.syncComments(token, cu.id);
        stats.timeEntries += await this.syncTimeEntries(
          token,
          integration.clickupTeamId,
          cu.id,
          usersByEmail,
          stats,
        );
      } catch (err) {
        stats.errors.push({ clickupTaskId: cu.id, message: `extras: ${(err as Error).message}` });
      }
    }

    await this.sweepDeleted(token, mapping, stats);
  }

  /** Apply non-snapshot metadata (type, custom fields, co-assignees) to an already-synced task. */
  private async applyTaskExtras(
    cu: CuTask,
    parentIds: Set<string>,
    usersByEmail: Map<string, User>,
  ): Promise<void> {
    const task = await this.taskRepo.findOne({
      where: { externalSource: SRC, externalId: cu.id },
    });
    if (!task) return;
    const type = deriveTaskType(cu, parentIds);
    const customFields = mapClickupCustomFields(cu.custom_fields);
    const nextCustom = customFields.length ? customFields : null;

    // ClickUp tasks can have several assignees; Flow keeps a primary (assigneeId,
    // snapshot-tracked) plus the full set in allAssigneeIds.
    const allIds = this.matchAssignees(cu, usersByEmail).map((u) => String(u.id));
    const nextAll = allIds.length ? allIds : null;

    if (
      task.type === type &&
      JSON.stringify(task.externalCustomFields ?? null) === JSON.stringify(nextCustom) &&
      JSON.stringify(task.allAssigneeIds ?? null) === JSON.stringify(nextAll)
    ) {
      return;
    }
    task.type = type;
    task.externalCustomFields = nextCustom;
    task.allAssigneeIds = nextAll;
    await this.taskRepo.save(task);
  }

  /** Import a task's ClickUp time entries as Flow TimeEntry rows, deduped by external id. */
  private async syncTimeEntries(
    token: string,
    teamId: string,
    clickupTaskId: string,
    usersByEmail: Map<string, User>,
    stats: ClickupSyncRunStats,
  ): Promise<number> {
    const task = await this.taskRepo.findOne({
      where: { externalSource: SRC, externalId: clickupTaskId },
    });
    if (!task) return 0;
    const entries = await this.api.getTaskTimeEntries(token, teamId, clickupTaskId);
    if (!entries.length) return 0;

    // Time entries can reference people not on the task itself — provision them too.
    const entryPeople = entries
      .map((e) => e.user)
      .filter((u): u is NonNullable<typeof u> => Boolean(u?.email));
    const users = entryPeople.length
      ? await this.provisionUsersByEmail(entryPeople, stats)
      : new Map<string, User>();

    const existing = await this.timeEntryRepo.find({
      where: { taskId: task.id, externalSource: SRC },
      select: { externalId: true },
    });
    const known = new Set(existing.map((e) => e.externalId));

    let inserted = 0;
    for (const entry of entries) {
      if (known.has(entry.id)) continue;
      const durationMs = Number(entry.duration ?? 0);
      if (!Number.isFinite(durationMs) || durationMs <= 0) continue; // skip running/invalid timers
      const start = msToDate(entry.start);
      if (!start) continue;
      const email = entry.user?.email?.toLowerCase();
      const userId = email ? users.get(email)?.id ?? usersByEmail.get(email)?.id ?? null : null;
      if (!userId) continue; // TimeEntry.userId is required
      await this.timeEntryRepo.save(
        this.timeEntryRepo.create({
          taskId: task.id,
          userId,
          description: entry.description ?? null,
          startTime: start,
          endTime: msToDate(entry.end),
          durationMinutes: Math.max(1, Math.round(durationMs / 60000)),
          isManual: true,
          externalSource: SRC,
          externalId: entry.id,
        }),
      );
      inserted++;
    }
    return inserted;
  }

  private async syncOneTask(
    cu: CuTask,
    mapping: ClickupListMapping,
    usersByEmail: Map<string, User>,
    stats: ClickupSyncRunStats,
  ): Promise<'created' | 'updated' | 'skipped' | 'conflict'> {
    const matchedUser = this.matchAssignee(cu, usersByEmail, stats);
    const creatorUser = cu.creator?.email
      ? usersByEmail.get(cu.creator.email.toLowerCase()) ?? null
      : null;
    const incoming: ClickupSyncSnapshot = {
      title: cu.name,
      description: normalizeDescription(cu.description ?? cu.text_content),
      overallStatus: mapClickupStatus(cu.status, mapping.statusOverrides),
      priority: mapClickupPriority(cu.priority?.priority),
      startDate: msToDate(cu.start_date)?.toISOString() ?? null,
      dueDate: msToDate(cu.due_date)?.toISOString() ?? null,
      assigneeEmail: matchedUser?.email.toLowerCase() ?? null,
      estimatedTotalMinutes: msToMinutes(cu.time_estimate),
    };

    const task = await this.taskRepo.findOne({
      where: { externalSource: SRC, externalId: cu.id },
      relations: { assignee: true },
      // Look through soft-deletes: a task deleted in Flow but still present in
      // ClickUp must be un-deleted in place, never re-created as a duplicate
      // externalId row.
      withDeleted: true,
    });

    if (task?.deletedAt) {
      // ClickUp wins over a Flow-side delete: restore the row and let the normal
      // update path below apply ClickUp's current values.
      await this.taskRepo.recover(task);
      task.deletedAt = null;
      await this.activityService.log({
        entityType: 'task',
        entityId: task.id,
        action: ActivityAction.Updated,
        projectId: task.projectId,
        oldValue: { deletedAt: 'deleted' },
        newValue: { deletedAt: null },
        metadata: { action: 'restored-by-sync' },
      });
    }

    if (!task) {
      const userMap = new Map<string, number>();
      if (matchedUser) userMap.set(`flow-a-${matchedUser.id}`, matchedUser.id);
      if (creatorUser) userMap.set(`flow-c-${creatorUser.id}`, creatorUser.id);
      const taskId = await this.dataSource.transaction((manager) =>
        this.writer.upsertTask(
          manager,
          {
            id: cu.id,
            projectId: mapping.clickupListId,
            title: cu.name,
            description: incoming.description ?? undefined,
            priority: incoming.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE',
            overallStatus: incoming.overallStatus,
            assigneeId: matchedUser ? `flow-a-${matchedUser.id}` : undefined,
            creatorId: creatorUser ? `flow-c-${creatorUser.id}` : undefined,
            estimatedTotalMinutes: incoming.estimatedTotalMinutes,
            dueDate: incoming.dueDate ?? undefined,
            startDate: incoming.startDate ?? undefined,
          },
          new Map([[mapping.clickupListId, mapping.projectId]]),
          userMap,
        ),
      );
      await this.stateRepo.save(
        this.stateRepo.create({
          taskId,
          clickupTaskId: cu.id,
          clickupListId: mapping.clickupListId,
          lastSyncedAt: new Date(),
          snapshot: incoming,
        }),
      );
      stats.created++;
      return 'created';
    }

    let state = await this.stateRepo.findOne({ where: { taskId: task.id } });
    const currentFlow = await this.buildFlowSnapshot(task);
    if (!state) {
      // Task came from a file import — adopt it into sync without flagging a conflict.
      state = this.stateRepo.create({
        taskId: task.id,
        clickupTaskId: cu.id,
        clickupListId: mapping.clickupListId,
        lastSyncedAt: new Date(),
        snapshot: currentFlow,
      });
    }
    state.clickupListId = mapping.clickupListId; // task may have moved lists in ClickUp

    const flowChanged = diffSnapshots(state.snapshot, currentFlow).length > 0;
    const incomingDiffs = diffSnapshots(currentFlow, incoming);

    if (incomingDiffs.length === 0) {
      state.lastSyncedAt = new Date();
      await this.stateRepo.save(state);
      stats.skipped++;
      return 'skipped';
    }

    if (!flowChanged) {
      const oldStatus = task.overallStatus;
      await this.applySnapshotToTask(task, incoming);
      if (oldStatus !== task.overallStatus) {
        await this.logStatusChange(task, oldStatus, null);
      }
      state.snapshot = incoming;
      state.lastSyncedAt = new Date();
      await this.stateRepo.save(state);
      stats.updated++;
      return 'updated';
    }

    // Both sides changed — flag (or refresh) an OPEN conflict, touch nothing else.
    await this.stateRepo.save(state);
    const run = await this.runRepo.findOne({
      where: { integrationId: mapping.integrationId, status: ClickupSyncRunStatus.Running },
      order: { id: 'DESC' },
    });
    const existing = await this.conflictRepo.findOne({
      where: { taskId: task.id, resolution: ClickupConflictResolution.Open },
    });
    const conflict =
      existing ??
      this.conflictRepo.create({ taskId: task.id, resolution: ClickupConflictResolution.Open });
    conflict.syncRunId = run?.id ?? conflict.syncRunId;
    conflict.fieldDiffs = incomingDiffs;
    conflict.clickupSnapshot = incoming;
    await this.conflictRepo.save(conflict);
    stats.conflicts++;
    return 'conflict';
  }

  private async syncComments(token: string, clickupTaskId: string): Promise<number> {
    const task = await this.taskRepo.findOne({
      where: { externalSource: SRC, externalId: clickupTaskId },
    });
    if (!task) return 0;
    const comments = await this.api.getTaskComments(token, clickupTaskId);
    if (!comments.length) return 0;

    const existing = await this.commentRepo.find({
      where: { taskId: task.id, externalSource: SRC },
      select: { externalId: true },
    });
    const known = new Set(existing.map((c) => c.externalId));
    const emails = [
      ...new Set(
        comments.map((c) => c.user?.email?.toLowerCase()).filter((e): e is string => Boolean(e)),
      ),
    ];
    const usersByEmail = await this.loadUsersByEmail(emails);

    let inserted = 0;
    for (const comment of comments) {
      if (known.has(comment.id)) continue;
      await this.commentRepo.save(
        this.commentRepo.create({
          taskId: task.id,
          authorId: comment.user?.email
            ? usersByEmail.get(comment.user.email.toLowerCase())?.id ?? null
            : null,
          content: comment.comment_text,
          externalSource: SRC,
          externalId: comment.id,
        }),
      );
      inserted++;
    }
    return inserted;
  }

  private async sweepDeleted(
    token: string,
    mapping: ClickupListMapping,
    stats: ClickupSyncRunStats,
  ): Promise<void> {
    const liveIds = await this.api.getAllTaskIds(token, mapping.clickupListId);
    const states = await this.stateRepo.find({
      where: { clickupListId: mapping.clickupListId },
      relations: { task: true },
    });
    for (const state of states) {
      if (liveIds.has(state.clickupTaskId)) continue;
      const task = state.task;
      if (task.overallStatus === TaskOverallStatus.Cancelled) continue;
      const openConflict = await this.conflictRepo.findOne({
        where: { taskId: task.id, resolution: ClickupConflictResolution.Open },
      });
      if (openConflict) continue;

      const oldStatus = task.overallStatus;
      task.overallStatus = TaskOverallStatus.Cancelled;
      await this.taskRepo.save(task);
      await this.logStatusChange(task, oldStatus, null);
      state.snapshot = { ...state.snapshot, overallStatus: TaskOverallStatus.Cancelled };
      state.lastSyncedAt = new Date();
      await this.stateRepo.save(state);
      stats.cancelled++;
    }
  }

  // ------------------------------------------------------------------
  // Helpers
  // ------------------------------------------------------------------

  private matchAssignee(
    cu: CuTask,
    usersByEmail: Map<string, User>,
    stats: ClickupSyncRunStats,
  ): User | null {
    const assignees = cu.assignees ?? [];
    if (!assignees.length) return null;
    for (const a of assignees) {
      const user = a.email ? usersByEmail.get(a.email.toLowerCase()) : undefined;
      if (user) return user;
    }
    stats.unmatchedAssignees++;
    return null;
  }

  /** All ClickUp assignees that resolve to a Flow user, in ClickUp order, deduped. */
  private matchAssignees(cu: CuTask, usersByEmail: Map<string, User>): User[] {
    const seen = new Set<number>();
    const users: User[] = [];
    for (const a of cu.assignees ?? []) {
      const user = a.email ? usersByEmail.get(a.email.toLowerCase()) : undefined;
      if (user && !seen.has(user.id)) {
        seen.add(user.id);
        users.push(user);
      }
    }
    return users;
  }

  private async loadUsersByEmail(emails: string[]): Promise<Map<string, User>> {
    if (!emails.length) return new Map();
    const users = await this.userRepo.find({ where: { email: In(emails) } });
    return new Map(users.map((u) => [u.email.toLowerCase(), u]));
  }

  /**
   * Resolve ClickUp people to Flow users by email, creating inactive stub users
   * (mirrors the file importer) for anyone not already in Flow — so assignees and
   * creators are never silently dropped.
   */
  private async provisionUsersByEmail(
    people: CuAssignee[],
    stats: ClickupSyncRunStats,
  ): Promise<Map<string, User>> {
    const byEmail = new Map<string, CuAssignee>();
    for (const p of people) if (p.email) byEmail.set(p.email.toLowerCase(), p);
    const map = await this.loadUsersByEmail([...byEmail.keys()]);

    for (const [email, person] of byEmail) {
      if (map.has(email)) continue;
      const username = person.username?.trim();
      const created = await this.userRepo.save(
        this.userRepo.create({
          email,
          firstName: username || email.split('@')[0],
          lastName: '',
          isActive: false,
          externalSource: SRC,
          externalId: String(person.id),
        }),
      );
      map.set(email, created);
      stats.usersProvisioned++;
    }
    return map;
  }

  private async buildFlowSnapshot(task: Task): Promise<ClickupSyncSnapshot> {
    let assigneeEmail: string | null = null;
    if (task.assigneeId) {
      const assignee =
        task.assignee ?? (await this.userRepo.findOne({ where: { id: task.assigneeId } }));
      assigneeEmail = assignee?.email.toLowerCase() ?? null;
    }
    return {
      title: task.title,
      description: task.description ?? null,
      overallStatus: task.overallStatus,
      priority: task.priority,
      startDate: task.startDate ? new Date(task.startDate).toISOString() : null,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString() : null,
      assigneeEmail,
      estimatedTotalMinutes: task.estimatedTotalMinutes ?? 0,
    };
  }

  private async applySnapshotToTask(task: Task, snap: ClickupSyncSnapshot): Promise<void> {
    task.title = snap.title;
    task.description = snap.description;
    task.overallStatus = snap.overallStatus as TaskOverallStatus;
    task.priority = snap.priority as TaskPriority;
    task.startDate = snap.startDate ? new Date(snap.startDate) : null;
    task.dueDate = snap.dueDate ? new Date(snap.dueDate) : null;
    task.estimatedTotalMinutes = snap.estimatedTotalMinutes;
    if (snap.assigneeEmail) {
      const user = await this.userRepo.findOne({ where: { email: snap.assigneeEmail } });
      task.assigneeId = user?.id ?? task.assigneeId;
    } else {
      task.assigneeId = null;
    }
    await this.taskRepo.save(task);
  }

  private async logStatusChange(
    task: Task,
    oldStatus: TaskOverallStatus,
    actorId: number | null,
  ): Promise<void> {
    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.StatusChanged,
      actorId,
      projectId: task.projectId,
      oldValue: oldStatus,
      newValue: task.overallStatus,
      metadata: { source: 'clickup-sync' },
    });
  }
}
