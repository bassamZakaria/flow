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
import { ClickUpMapperService } from '@/apps/import/clickup-mapper.service';
import { ClickupApiClient, ClickupApiError, CuTask } from './clickup-api.client';
import {
  diffSnapshots,
  mapClickupPriority,
  mapClickupStatus,
  msToDate,
  msToMinutes,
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
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly api: ClickupApiClient,
    private readonly mapper: ClickUpMapperService,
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
      where: { uuid: conflictUuid },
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

    // Match assignees by email (lowercased both sides).
    const emails = new Set<string>();
    for (const cu of cuTasks) {
      for (const a of cu.assignees ?? []) {
        if (a.email) emails.add(a.email.toLowerCase());
      }
    }
    const usersByEmail = await this.loadUsersByEmail([...emails]);

    const touched: CuTask[] = [];
    for (const cu of cuTasks) {
      try {
        await this.syncOneTask(cu, mapping, usersByEmail, stats);
        // Any re-fetched task may carry new comments (a comment bumps
        // date_updated without changing synced fields).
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

    // Comments for created/updated tasks, deduped by external comment id.
    for (const cu of touched) {
      try {
        stats.comments += await this.syncComments(token, cu.id);
      } catch (err) {
        stats.errors.push({ clickupTaskId: cu.id, message: `comments: ${(err as Error).message}` });
      }
    }

    await this.sweepDeleted(token, mapping, stats);
  }

  private async syncOneTask(
    cu: CuTask,
    mapping: ClickupListMapping,
    usersByEmail: Map<string, User>,
    stats: ClickupSyncRunStats,
  ): Promise<'created' | 'updated' | 'skipped' | 'conflict'> {
    const matchedUser = this.matchAssignee(cu, usersByEmail, stats);
    const incoming: ClickupSyncSnapshot = {
      title: cu.name,
      description: cu.description ?? null,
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
    });

    if (!task) {
      const taskId = await this.dataSource.transaction((manager) =>
        this.mapper.upsertTask(
          manager,
          {
            id: cu.id,
            projectId: mapping.clickupListId,
            title: cu.name,
            description: cu.description ?? undefined,
            priority: incoming.priority as 'URGENT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE',
            overallStatus: incoming.overallStatus,
            assigneeId: matchedUser ? `flow-${matchedUser.id}` : undefined,
            estimatedTotalMinutes: incoming.estimatedTotalMinutes,
            dueDate: incoming.dueDate ?? undefined,
            startDate: incoming.startDate ?? undefined,
          },
          new Map([[mapping.clickupListId, mapping.projectId]]),
          matchedUser ? new Map([[`flow-${matchedUser.id}`, matchedUser.id]]) : new Map(),
          {
            counts: {
              users: { created: 0, updated: 0 },
              workspaces: { created: 0, updated: 0 },
              projects: { created: 0, updated: 0 },
              tasks: { created: 0, updated: 0 },
              comments: { created: 0, updated: 0 },
              timeEntries: { created: 0, updated: 0 },
            },
            errors: [],
          },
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

  private async loadUsersByEmail(emails: string[]): Promise<Map<string, User>> {
    if (!emails.length) return new Map();
    const users = await this.userRepo.find({ where: { email: In(emails) } });
    return new Map(users.map((u) => [u.email.toLowerCase(), u]));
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
