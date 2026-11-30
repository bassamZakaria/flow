import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, EntityManager, FindOptionsWhere, In, IsNull, Not, Repository } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TaskAttachment } from '@/data-service/entities/task/task-attachment.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { ProjectList } from '@/data-service/entities/project/project-list.entity';
import {
  DependencyType,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  ActivityAction,
  WorkspaceRole,
} from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { parseMentions } from './utils/parse-mentions';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import {
  BulkMoveTasksDto,
  BulkUpdateTasksDto,
  CreateChecklistDto,
  CreateChecklistItemDto,
  CreateCommentDto,
  CreateDependencyDto,
  CreateRelationshipDto,
  CreateTaskDto,
  ListTasksDto,
  MoveTaskDto,
  UpdateChecklistItemDto,
  UpdateCommentDto,
  UpdateTaskDto,
} from './dtos/request-dtos/task.dto';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { TaskChecklist } from '@/data-service/entities/task/task-checklist.entity';
import { ChecklistItem } from '@/data-service/entities/task/checklist-item.entity';
import { TaskRelationship } from '@/data-service/entities/task/task-relationship.entity';
import { TaskWatcher } from '@/data-service/entities/task/task-watcher.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { computeNewPosition } from './utils/fractional-position';
import { AuditService } from '@/apps/audit/audit.service';
import { AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { PermissionKey } from '@/common/enums/permission.enums';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { WorkspaceMemberGuard } from '@/apps/users/workspace-member.guard';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskComment) private readonly commentRepo: Repository<TaskComment>,
    @InjectRepository(TaskAttachment) private readonly attachmentRepo: Repository<TaskAttachment>,
    @InjectRepository(TaskDependency) private readonly dependencyRepo: Repository<TaskDependency>,
    @InjectRepository(TaskChecklist) private readonly checklistRepo: Repository<TaskChecklist>,
    @InjectRepository(ChecklistItem) private readonly checklistItemRepo: Repository<ChecklistItem>,
    @InjectRepository(TaskRelationship) private readonly relationshipRepo: Repository<TaskRelationship>,
    @InjectRepository(TaskWatcher) private readonly watcherRepo: Repository<TaskWatcher>,
    @InjectRepository(TimeEntry) private readonly timeEntryRepo: Repository<TimeEntry>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projectsService: ProjectsService,
    private readonly usersService: UsersService,
    private readonly lifecycle: TaskLifecycleService,
    private readonly activityService: ActivityService,
    private readonly notifications: NotificationsService,
    private readonly lifecycleSync: LifecycleAssigneeSyncService,
    private readonly audit: AuditService,
    private readonly workspaceMembers: WorkspaceMemberGuard,
    private readonly allowlists: AllowlistsService,
    private readonly permissions: PermissionsService,
  ) {}

  // -----------------------------------------------------------------------
  // Create
  // -----------------------------------------------------------------------
  async create(dto: CreateTaskDto): Promise<Task> {
    const isEpic = (dto.type ?? TaskType.Task) === TaskType.Epic;
    if (
      isEpic &&
      (dto.assigneeUuid !== undefined ||
        (dto.assigneeUuids && dto.assigneeUuids.length) ||
        (dto.lifecycleSteps && dto.lifecycleSteps.length))
    ) {
      ExceptionUtility.badRequest(
        "Epic tasks cannot have assignees; assign the child tasks' lifecycle steps.",
      );
    }
    const project = await this.projectsService.findByUuid(dto.projectUuid);
    const creator = dto.creatorUuid ? await this.usersService.findByUuid(dto.creatorUuid) : null;
    const assignee = dto.assigneeUuid ? await this.usersService.findByUuid(dto.assigneeUuid) : null;
    const parent = dto.parentTaskUuid
      ? await this.taskRepo.findOne({ where: { uuid: dto.parentTaskUuid } })
      : null;
    if (dto.parentTaskUuid && !parent) ExceptionUtility.notFound('Parent Task', dto.parentTaskUuid);

    const created = await this.dataSource.transaction(async (manager) => {
      // Resolve target board column (either explicit or first col of default board)
      let columnId: number | null = null;
      if (dto.boardColumnUuid) {
        columnId = await this.resolveColumnInProject(manager, dto.boardColumnUuid, project.id);
      } else if (project.defaultBoardId) {
        const firstCol = await manager.findOne(BoardColumn, {
          where: { boardId: project.defaultBoardId },
          order: { position: 'ASC' },
        });
        columnId = firstCol?.id ?? null;
      }

      // Compute position: append to column (max + 1000)
      let position = 1000;
      if (columnId) {
        const max = await manager
          .createQueryBuilder(Task, 't')
          .select('MAX(t.position)', 'max')
          .where('t.board_column_id = :id', { id: columnId })
          .getRawOne<{ max: number | null }>();
        position = (max?.max ?? 0) + 1000;
      }

      // Reserve task number atomically (row update within transaction)
      const taskNumber = await this.reserveNextTaskNumber(manager, project);

      // Resolve project list if specified
      let projectListId: number | null = null;
      if (dto.projectListUuid) {
        projectListId = await this.resolveListInProject(manager, dto.projectListUuid, project.id);
      }

      const taskType = dto.type ?? TaskType.Task;
      const task = manager.create(Task, {
        projectId: project.id,
        boardColumnId: columnId,
        projectListId,
        taskNumber,
        title: dto.title,
        description: dto.description ?? null,
        type: taskType,
        priority: dto.priority ?? TaskPriority.None,
        assigneeId: null,
        creatorId: creator?.id ?? null,
        dueDate: dto.dueDate ?? null,
        startDate: dto.startDate ?? null,
        position,
        parentTaskId: parent?.id ?? null,
        overallStatus: TaskOverallStatus.Todo,
      });
      const saved = await manager.save(Task, task);

      // Auto-create lifecycle steps (for TASK/BUG types)
      await this.lifecycle.initializeLifecycle(manager, saved);

      // Fan-out the top-level assignee(s)/estimate to all lifecycle steps,
      // applying any per-step overrides from `dto.lifecycleSteps[]` first so
      // they win over the fan-out values.
      if (taskType !== TaskType.Epic) {
        // Resolve and authorize the task-level multi-assignee list.
        let resolvedTaskLevelIds: string[] = [];
        if (dto.assigneeUuids && dto.assigneeUuids.length) {
          resolvedTaskLevelIds = await this.workspaceMembers.assertAllMembers(
            dto.assigneeUuids,
            project.workspaceId,
          );
        } else if (assignee) {
          resolvedTaskLevelIds = await this.workspaceMembers.assertAllMembers(
            [assignee.uuid],
            project.workspaceId,
          );
        }

        const stepRows = await manager.find(TaskLifecycleStep, {
          where: { taskId: saved.id },
          relations: { workflowStep: true },
        });
        const rowByStepUuid = new Map(stepRows.map((r) => [r.workflowStep.uuid, r]));

        const priorByRowId = new Map<number, { assigneeIds: string[]; estimatedMinutes: number }>(
          stepRows.map((r) => [r.id, {
            assigneeIds: (r.assigneeIds ?? []).slice(),
            estimatedMinutes: r.estimatedMinutes ?? 0,
          }]),
        );

        // Apply per-step overrides first; track which rows were overridden so
        // the fan-out below skips them.
        const overriddenRowIds = new Set<number>();
        const overrides = dto.lifecycleSteps ?? [];
        let changed = false;
        for (const o of overrides) {
          const row = rowByStepUuid.get(o.stepUuid);
          if (!row) {
            ExceptionUtility.badRequest(
              `lifecycleSteps[].stepUuid does not belong to this task's workflow: ${o.stepUuid}`,
            );
          }
          if (o.assigneeUuids !== undefined) {
            const ids = await this.workspaceMembers.assertAllMembers(
              o.assigneeUuids,
              project.workspaceId,
            );
            row!.assigneeIds = ids.length ? ids : null;
            changed = true;
          }
          if (o.estimatedMinutes !== undefined && o.estimatedMinutes !== null) {
            row!.estimatedMinutes = o.estimatedMinutes;
            changed = true;
          }
          overriddenRowIds.add(row!.id);
        }

        // Fan-out task-level values to non-overridden rows.
        for (const row of stepRows) {
          if (overriddenRowIds.has(row.id)) continue;
          if (resolvedTaskLevelIds.length) {
            row.assigneeIds = resolvedTaskLevelIds;
            changed = true;
          }
          if (dto.estimatedMinutes !== undefined && dto.estimatedMinutes !== null) {
            row.estimatedMinutes = dto.estimatedMinutes;
            changed = true;
          }
        }
        if (changed) {
          await manager.save(TaskLifecycleStep, stepRows);
        }
        await this.lifecycleSync.syncTaskFromSteps(manager, saved.id);

        // Activity log per overridden row.
        for (const o of overrides) {
          const row = rowByStepUuid.get(o.stepUuid)!;
          const prior = priorByRowId.get(row.id)!;
          if (o.assigneeUuids !== undefined) {
            await this.activityService.log({
              entityType: 'task_lifecycle_step',
              entityId: row.id,
              action: ActivityAction.Assigned,
              projectId: saved.projectId,
              oldValue: { assigneeIds: prior.assigneeIds },
              newValue: { assigneeIds: row.assigneeIds ?? [] },
              metadata: {
                field: 'assigneeIds',
                workflowStepId: row.workflowStepId,
                taskId: saved.id,
                source: 'create',
              },
            });
          }
          if (o.estimatedMinutes !== undefined && o.estimatedMinutes !== null) {
            await this.activityService.log({
              entityType: 'task_lifecycle_step',
              entityId: row.id,
              action: ActivityAction.Updated,
              projectId: saved.projectId,
              oldValue: { estimatedMinutes: prior.estimatedMinutes },
              newValue: { estimatedMinutes: row.estimatedMinutes },
              metadata: {
                field: 'estimatedMinutes',
                workflowStepId: row.workflowStepId,
                taskId: saved.id,
                source: 'create',
              },
            });
          }
        }
      }

      // Re-read so the returned task reflects the synced mirror fields.
      return manager.findOneOrFail(Task, { where: { id: saved.id } });
    });
    await this.audit.log({
      action: AuditAction.TaskCreated,
      resourceType: 'Task',
      resourceUuid: created.uuid,
      metadata: { title: created.title, projectUuid: dto.projectUuid },
    });
    return created;
  }

  // Atomically reserve the next task number for a project using Postgres
  // `UPDATE ... RETURNING`, safe under concurrent writers.
  private async reserveNextTaskNumber(
    manager: DataSource['manager'] | Record<string, unknown>,
    project: Project,
  ): Promise<number> {
    const m = manager as { query: (sql: string, params?: unknown[]) => Promise<unknown> };
    const result = (await m.query(
      'UPDATE project SET task_sequence = task_sequence + 1 WHERE id = $1 RETURNING task_sequence',
      [project.id],
    )) as unknown;
    // The pg driver returns `[rows, rowCount]` for UPDATE…RETURNING, not just rows.
    // Normalise both shapes to always read the first row's task_sequence.
    const rows = Array.isArray(result) && Array.isArray(result[0])
      ? (result[0] as Array<{ task_sequence: number }>)
      : (result as Array<{ task_sequence: number }>);
    return rows[0]?.task_sequence ?? 1;
  }

  // -----------------------------------------------------------------------
  // Read
  // -----------------------------------------------------------------------
  async listForProject(
    projectUuid: string,
    dto: ListTasksDto,
    currentUserUuid?: string,
  ): Promise<{ items: Task[]; meta: { page: number; pageSize: number; total: number } }> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const qb = this.taskRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.boardColumn', 'col')
      .where('t.project_id = :pid', { pid: project.id });
    return this.runListQuery(qb, dto, currentUserUuid);
  }

  async listForWorkspace(
    workspaceUuid: string,
    dto: ListTasksDto,
    currentUserUuid?: string,
    caller?: AuthenticatedUser,
  ): Promise<{ items: Task[]; meta: { page: number; pageSize: number; total: number } }> {
    const qb = this.taskRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.boardColumn', 'col')
      .innerJoin('t.project', 'p')
      .where(
        'p.workspace_id = (SELECT id FROM workspace WHERE uuid = :wsuuid)',
        { wsuuid: workspaceUuid },
      )
      .andWhere('p.deleted_at IS NULL');
    if (dto.projectUuid) {
      qb.andWhere('p.uuid = :puuid', { puuid: dto.projectUuid });
    }
    await this.hideDisallowedProjects([qb], caller);
    return this.runListQuery(qb, dto, currentUserUuid);
  }

  /**
   * Returns the live counts powering the QuickFilterBar smart-preset chips
   * on the List + Everything feed. All five counts come back in one
   * round-trip via Promise.all on top of the same scoped query builder
   * (project- or workspace-scoped) used by listFor*. Excludes soft-deleted
   * tasks (TypeORM applies the filter automatically) and never includes
   * Done / Cancelled in counts where the chip is action-oriented.
   */
  async presetCountsForProject(
    projectUuid: string,
    currentUserUuid?: string,
  ): Promise<import('./dtos/response-dtos/preset-counts.dto').PresetCountsDto> {
    const project = await this.projectsService.findByUuid(projectUuid);
    return this.runPresetCounts(
      () => this.taskRepo.createQueryBuilder('t').where('t.project_id = :pid', { pid: project.id }),
      currentUserUuid,
    );
  }

  async presetCountsForWorkspace(
    workspaceUuid: string,
    currentUserUuid?: string,
    caller?: AuthenticatedUser,
  ): Promise<import('./dtos/response-dtos/preset-counts.dto').PresetCountsDto> {
    const hidden = await this.allowlists.hiddenProjectIdsFor(caller);
    return this.runPresetCounts(
      () => {
        const qb = this.taskRepo
          .createQueryBuilder('t')
          .innerJoin('t.project', 'p')
          .where('p.workspace_id = (SELECT id FROM workspace WHERE uuid = :wsuuid)', {
            wsuuid: workspaceUuid,
          })
          .andWhere('p.deleted_at IS NULL');
        if (hidden.length > 0) qb.andWhere('p.id NOT IN (:...hiddenProjectIds)', { hiddenProjectIds: hidden });
        return qb;
      },
      currentUserUuid,
    );
  }

  private async runPresetCounts(
    baseQb: () => ReturnType<Repository<Task>['createQueryBuilder']>,
    currentUserUuid: string | undefined,
  ): Promise<import('./dtos/response-dtos/preset-counts.dto').PresetCountsDto> {
    const openOnly = (qb: ReturnType<Repository<Task>['createQueryBuilder']>) =>
      qb.andWhere('t.overall_status NOT IN (:...openSts)', {
        openSts: [TaskOverallStatus.Done, TaskOverallStatus.Cancelled],
      });

    const myOpenQb = openOnly(baseQb());
    if (currentUserUuid) {
      myOpenQb.andWhere(
        't.assignee_id = (SELECT id FROM "user" WHERE uuid = :auuid)',
        { auuid: currentUserUuid },
      );
    } else {
      // Without a user, "My open" is empty rather than undefined behaviour.
      myOpenQb.andWhere('1 = 0');
    }

    const overdueQb = openOnly(baseQb()).andWhere('t.due_date < CURRENT_DATE');

    const inReviewQb = openOnly(baseQb()).andWhere(`EXISTS (
      SELECT 1 FROM workflow_step ws
      WHERE ws.id = t.current_step_id
        AND LOWER(ws.name) LIKE '%review%'
    )`);
    if (currentUserUuid) {
      inReviewQb.andWhere(
        't.assignee_id = (SELECT id FROM "user" WHERE uuid = :auuid)',
        { auuid: currentUserUuid },
      );
    }

    const blockedQb = openOnly(baseQb()).andWhere(`EXISTS (
      SELECT 1 FROM task_dependency td
      INNER JOIN task pred ON pred.id = td.predecessor_task_id
      WHERE td.successor_task_id = t.id
        AND pred.deleted_at IS NULL
        AND pred.overall_status NOT IN ('DONE', 'CANCELLED')
    )`);

    const recentlyUpdatedQb = baseQb().andWhere(
      "t.updated_at > (NOW() - INTERVAL '24 hours')",
    );

    const [myOpen, overdue, inReview, blocked, recentlyUpdated] = await Promise.all([
      myOpenQb.getCount(),
      overdueQb.getCount(),
      inReviewQb.getCount(),
      blockedQb.getCount(),
      recentlyUpdatedQb.getCount(),
    ]);

    return { myOpen, overdue, inReview, blocked, recentlyUpdated };
  }

  private async runListQuery(
    qb: ReturnType<Repository<Task>['createQueryBuilder']>,
    dto: ListTasksDto,
    currentUserUuid?: string,
  ): Promise<{ items: Task[]; meta: { page: number; pageSize: number; total: number } }> {
    if (dto.boardUuid) {
      qb.andWhere(
        `col.board_id = (SELECT id FROM board WHERE uuid = :buuid)`,
        { buuid: dto.boardUuid },
      );
    }
    if (dto.columnUuid) qb.andWhere('col.uuid = :cuuid', { cuuid: dto.columnUuid });
    if (dto.status) qb.andWhere('t.overall_status = :status', { status: dto.status });
    if (dto.type) qb.andWhere('t.type = :type', { type: dto.type });
    if (dto.priority) qb.andWhere('t.priority = :priority', { priority: dto.priority });
    if (dto.assigneeUuid) {
      qb.andWhere(
        `t.assignee_id = (SELECT id FROM "user" WHERE uuid = :auuid)`,
        { auuid: dto.assigneeUuid },
      );
    }
    if (dto.parentTaskUuid) {
      // PR9: match against live parents only — raw subquery bypasses TypeORM's
      // automatic deleted_at filter on the outer entity.
      qb.andWhere(
        `t.parent_task_id = (SELECT id FROM task WHERE uuid = :puuid AND deleted_at IS NULL)`,
        { puuid: dto.parentTaskUuid },
      );
    }
    if (dto.topLevelOnly) {
      qb.andWhere('t.parent_task_id IS NULL');
    }
    if (dto.isBlocked) {
      qb.andWhere(`EXISTS (
        SELECT 1 FROM task_dependency td
        INNER JOIN task pred ON pred.id = td.predecessor_task_id
        WHERE td.successor_task_id = t.id
          AND pred.deleted_at IS NULL
          AND pred.overall_status NOT IN ('DONE', 'CANCELLED')
      )`);
    }
    if (dto.isInReview) {
      qb.andWhere(`EXISTS (
        SELECT 1 FROM workflow_step ws
        WHERE ws.id = t.current_step_id
          AND LOWER(ws.name) LIKE '%review%'
      )`);
    }
    if (dto.q) {
      qb.andWhere(
        new Brackets((b) => {
          b.where('t.title LIKE :q', { q: `%${dto.q}%` }).orWhere(
            't.description LIKE :q',
            { q: `%${dto.q}%` },
          );
        }),
      );
    }

    qb.leftJoinAndSelect('t.assignee', 'assignee')
      .orderBy('col.position', 'ASC')
      .addOrderBy('t.position', 'ASC')
      .skip(dto.skip)
      .take(dto.take);

    const [items, total] = await qb.getManyAndCount();

    if (items.length > 0) {
      const ids = items.map((i) => i.id);
      const counts = await this.taskRepo
        .createQueryBuilder('c')
        .select('c.parent_task_id', 'parentId')
        .addSelect('COUNT(*)', 'count')
        .where('c.parent_task_id IN (:...ids)', { ids })
        .andWhere('c.deleted_at IS NULL')
        .groupBy('c.parent_task_id')
        .getRawMany<{ parentId: number; count: string }>();
      const countMap = new Map(counts.map((r) => [r.parentId, parseInt(r.count, 10)]));

      const allUserIds = new Set<number>();
      for (const item of items) {
        for (const s of item.allAssigneeIds ?? []) {
          const n = Number(s);
          if (Number.isFinite(n)) allUserIds.add(n);
        }
      }
      const usersById = new Map<number, User>();
      if (allUserIds.size) {
        const users = await this.dataSource.getRepository(User).find({
          where: { id: In(Array.from(allUserIds)) },
        });
        for (const u of users) usersById.set(u.id, u);
      }
      const assigneeMap = new Map<number, User[]>();
      for (const item of items) {
        const arr: User[] = [];
        for (const s of item.allAssigneeIds ?? []) {
          const u = usersById.get(Number(s));
          if (u) arr.push(u);
        }
        assigneeMap.set(item.id, arr);
      }

      const stepMap = await this.lifecycle.computeCurrentStepsBulk(
        this.dataSource.manager,
        ids,
      );

      // Total tracked minutes across all users, per task.
      const actualRows: Array<{ taskId: number; total: string }> = await this.timeEntryRepo
        .createQueryBuilder('e')
        .select('e.task_id', 'taskId')
        .addSelect('COALESCE(SUM(e.duration_minutes), 0)', 'total')
        .where('e.task_id IN (:...ids)', { ids })
        .groupBy('e.task_id')
        .getRawMany();
      const actualMap = new Map(actualRows.map((r) => [Number(r.taskId), Number(r.total)]));

      // Current user's tracked minutes, per task.
      let userActualMap = new Map<number, number>();
      if (currentUserUuid) {
        const currentUser = await this.dataSource.getRepository(User).findOne({
          where: { uuid: currentUserUuid },
          select: ['id'],
        });
        if (currentUser) {
          const userRows: Array<{ taskId: number; total: string }> = await this.timeEntryRepo
            .createQueryBuilder('e')
            .select('e.task_id', 'taskId')
            .addSelect('COALESCE(SUM(e.duration_minutes), 0)', 'total')
            .where('e.task_id IN (:...ids)', { ids })
            .andWhere('e.user_id = :uid', { uid: currentUser.id })
            .groupBy('e.task_id')
            .getRawMany();
          userActualMap = new Map(userRows.map((r) => [Number(r.taskId), Number(r.total)]));
        }
      }

      for (const item of items) {
        (item as unknown as Record<string, unknown>)['subtaskCount'] = countMap.get(item.id) ?? 0;
        (item as unknown as Record<string, unknown>)['assignees'] = assigneeMap.get(item.id) ?? [];
        (item as unknown as Record<string, unknown>)['currentLifecycleStep'] = stepMap.get(item.id) ?? null;
        (item as unknown as Record<string, unknown>)['actualTotalMinutes'] = actualMap.get(item.id) ?? 0;
        (item as unknown as Record<string, unknown>)['userActualMinutes'] = userActualMap.get(item.id) ?? 0;
      }
    }

    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  private async hideDisallowedProjects(
    qbs: Array<{ andWhere: (where: string, params: Record<string, unknown>) => unknown }>,
    caller?: AuthenticatedUser,
  ): Promise<void> {
    const hidden = await this.allowlists.hiddenProjectIdsFor(caller);
    if (hidden.length === 0) return;
    for (const qb of qbs) qb.andWhere('p.id NOT IN (:...hiddenProjectIds)', { hiddenProjectIds: hidden });
  }

  async globalSearch(q: string, workspaceId: number, caller?: AuthenticatedUser): Promise<{
    tasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; projectUuid: string; type: string; overallStatus: string; priority: string }>;
    projects: Array<{ uuid: string; name: string; key: string }>;
    comments: Array<{ uuid: string; excerpt: string; taskUuid: string; taskTitle: string; taskNumber: number; projectKey: string; projectUuid: string; createdAt: string }>;
  }> {
    const empty = { tasks: [], projects: [], comments: [] };
    if (!q || q.trim().length < 2) return empty;
    if (!workspaceId) return empty;
    const trimmed = q.trim();
    const like = `%${trimmed}%`;

    // Match PRJ-123 style task keys — precise resolver.
    const keyMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9_]*)-(\d+)$/);
    const numericMatch = /^\d+$/.test(trimmed) ? Number(trimmed) : null;

    const tasksQb = this.taskRepo
      .createQueryBuilder('t')
      .leftJoin('t.project', 'p')
      .select([
        't.uuid AS uuid',
        't.title AS title',
        't.taskNumber AS "taskNumber"',
        'p.key AS "projectKey"',
        'p.uuid AS "projectUuid"',
        't.type AS type',
        't.overall_status AS "overallStatus"',
        't.priority AS priority',
      ])
      .where(new Brackets((b) => {
        b.where('t.title LIKE :q', { q: like })
          .orWhere('t.description LIKE :q', { q: like });
        if (numericMatch !== null) b.orWhere('t.task_number = :n', { n: numericMatch });
        if (keyMatch) {
          b.orWhere(new Brackets((bb) =>
            bb.where('p.key = :k', { k: keyMatch[1].toUpperCase() })
              .andWhere('t.task_number = :n2', { n2: Number(keyMatch[2]) }),
          ));
        }
      }))
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.workspace_id = :wid', { wid: workspaceId })
      .orderBy('t.updatedAt', 'DESC')
      .limit(15);

    const projectsQb = this.dataSource
      .getRepository(Project)
      .createQueryBuilder('p')
      .select(['p.uuid AS uuid', 'p.name AS name', 'p.key AS key'])
      .where(new Brackets((b) => {
        b.where('p.name LIKE :q', { q: like })
          .orWhere('p.key LIKE :q', { q: like });
      }))
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.workspace_id = :wid', { wid: workspaceId })
      .limit(5);

    const commentsQb = this.commentRepo
      .createQueryBuilder('c')
      .leftJoin('c.task', 't')
      .leftJoin('t.project', 'p')
      .select([
        'c.uuid AS uuid',
        'c.content AS content',
        'c.created_at AS "createdAt"',
        't.uuid AS "taskUuid"',
        't.title AS "taskTitle"',
        't.taskNumber AS "taskNumber"',
        'p.key AS "projectKey"',
        'p.uuid AS "projectUuid"',
      ])
      .where('c.content LIKE :q', { q: like })
      .andWhere('c.deleted_at IS NULL')
      .andWhere('t.deleted_at IS NULL')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.workspace_id = :wid', { wid: workspaceId })
      .orderBy('c.created_at', 'DESC')
      .limit(10);

    await this.hideDisallowedProjects([tasksQb, projectsQb, commentsQb], caller);
    const [tasks, projects, commentsRows] = await Promise.all([
      tasksQb.getRawMany(),
      projectsQb.getRawMany(),
      commentsQb.getRawMany(),
    ]);
    const comments = commentsRows.map((r) => ({
      uuid: r.uuid,
      excerpt: String(r.content ?? '').slice(0, 200),
      taskUuid: r.taskUuid,
      taskTitle: r.taskTitle,
      taskNumber: r.taskNumber,
      projectKey: r.projectKey,
      projectUuid: r.projectUuid,
      createdAt: r.createdAt,
    }));

    return { tasks, projects, comments };
  }

  async listRecentlyDeleted(projectUuid: string, limit = 50): Promise<Task[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    return this.taskRepo.find({
      where: { projectId: project.id, deletedAt: Not(IsNull()) } as FindOptionsWhere<Task>,
      order: { deletedAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), 200),
      withDeleted: true,
    });
  }

  async restore(uuid: string): Promise<Task> {
    const task = await this.taskRepo.findOne({ where: { uuid }, withDeleted: true });
    if (!task) ExceptionUtility.notFound('Task', uuid);
    if (!task!.deletedAt) ExceptionUtility.badRequest('Task is not deleted');
    await this.taskRepo.recover(task!);
    const restored = await this.taskRepo.findOne({ where: { uuid } });
    if (!restored) ExceptionUtility.notFound('Task', uuid);
    await this.activityService.log({
      entityType: 'task',
      entityId: restored!.id,
      action: ActivityAction.Updated,
      projectId: restored!.projectId,
      oldValue: { deletedAt: task!.deletedAt },
      newValue: { deletedAt: null },
      metadata: { action: 'restore' },
    });
    return restored!;
  }

  async findByUuid(uuid: string): Promise<Task> {
    const task = await this.taskRepo.findOne({
      where: { uuid },
      relations: { boardColumn: true, creator: true, assignee: true },
    });
    if (!task) ExceptionUtility.notFound('Task', uuid);
    return task!;
  }

  async listSubtasks(parentUuid: string, caller: AuthenticatedUser | undefined): Promise<Task[]> {
    const parent = await this.findByUuid(parentUuid);
    const hidden = new Set(await this.allowlists.hiddenProjectIdsFor(caller));
    const subtasks = await this.taskRepo.find({
      where: { parentTaskId: parent.id },
      relations: { boardColumn: true, assignee: true },
      order: { position: 'ASC' },
    });
    return subtasks.filter((t) => !hidden.has(t.projectId));
  }

  async findHydrated(uuid: string, caller: AuthenticatedUser | undefined): Promise<Record<string, unknown>> {
    const task = await this.findByUuid(uuid);
    const hidden = new Set(await this.allowlists.hiddenProjectIdsFor(caller));
    const visible = (t: Task | null | undefined) => !!t && !hidden.has(t.projectId);
    const [comments, attachments, allOutDeps, allInDeps, allSubtasks, linkedParent, checklists, assigneeUsers, relationships, watchers] = await Promise.all([
      this.commentRepo.find({
        where: { taskId: task.id },
        relations: { author: true },
        order: { createdAt: 'ASC' },
      }),
      this.attachmentRepo.find({ where: { taskId: task.id } }),
      this.dependencyRepo.find({
        where: { predecessorTaskId: task.id },
        relations: { successorTask: true },
      }),
      this.dependencyRepo.find({
        where: { successorTaskId: task.id },
        relations: { predecessorTask: true },
      }),
      this.taskRepo.find({
        where: { parentTaskId: task.id },
        relations: { boardColumn: true, assignee: true },
        order: { position: 'ASC' },
      }),
      task.parentTaskId
        ? this.taskRepo.findOne({ where: { id: task.parentTaskId }, relations: { boardColumn: true } })
        : null,
      this.listChecklists(uuid),
      (task.allAssigneeIds && task.allAssigneeIds.length)
        ? this.dataSource.getRepository(User).find({
            where: { id: In(task.allAssigneeIds.map((s) => Number(s)).filter(Number.isFinite)) },
          })
        : Promise.resolve([] as User[]),
      this.listRelationships(uuid, caller),
      this.listWatchers(uuid),
    ]);
    const outDeps = allOutDeps.filter((d) => visible(d.successorTask));
    const inDeps = allInDeps.filter((d) => visible(d.predecessorTask));
    const subtasks = allSubtasks.filter(visible);
    const parentTask = visible(linkedParent) ? linkedParent : null;
    const currentLifecycleStep = await this.lifecycle.computeCurrentStep(
      this.dataSource.manager,
      task.id,
    );
    const derivedAssignees =
      task.type === TaskType.Epic ? await this.computeEpicAssignees(task.id) : [];
    const workflowRefs = await this.lifecycle.resolveTaskWorkflowUuids(
      this.dataSource.manager,
      task,
    );
    return {
      ...task,
      ...workflowRefs,
      comments,
      attachments,
      dependencies: {
        outgoing: outDeps,
        incoming: inDeps,
      },
      subtasks,
      subtaskCount: subtasks.length,
      parentTask: parentTask ?? null,
      assignees: task.type === TaskType.Epic ? derivedAssignees : assigneeUsers,
      derivedAssignees,
      checklists,
      relationships,
      watchers,
      currentLifecycleStep,
    };
  }

  async getDerivedAssignees(taskUuid: string): Promise<User[]> {
    const task = await this.findByUuid(taskUuid);
    if (task.type !== TaskType.Epic) {
      const ids = (task.allAssigneeIds ?? []).map((s) => Number(s)).filter(Number.isFinite);
      return ids.length
        ? this.dataSource.getRepository(User).find({ where: { id: In(ids) } })
        : [];
    }
    return this.computeEpicAssignees(task.id);
  }

  private async computeEpicAssignees(epicId: number): Promise<User[]> {
    const children = await this.taskRepo.find({
      where: { parentTaskId: epicId },
      select: ['id', 'allAssigneeIds'],
    });
    const idSet = new Set<number>();
    for (const c of children) {
      for (const s of c.allAssigneeIds ?? []) {
        const n = Number(s);
        if (Number.isFinite(n)) idSet.add(n);
      }
    }
    if (!idSet.size) return [];
    return this.dataSource.getRepository(User).find({
      where: { id: In(Array.from(idSet)) },
    });
  }

  // -----------------------------------------------------------------------
  // Update / delete
  // -----------------------------------------------------------------------
  async update(uuid: string, dto: UpdateTaskDto, outerManager?: EntityManager): Promise<Task> {
    const task = await this.findByUuid(uuid);
    if (
      (dto as any).assigneeUuid !== undefined ||
      (dto as any).assigneeUuids !== undefined
    ) {
      ExceptionUtility.badRequest(
        'Assignee is managed per lifecycle step. Use PATCH /lifecycle-steps/:uuid.',
      );
    }
    if ((dto as any).estimatedMinutes !== undefined) {
      ExceptionUtility.badRequest(
        'Estimate is managed per lifecycle step. Use PATCH /lifecycle-steps/:uuid.',
      );
    }
    const prevAssigneeId = task.assigneeId ?? null;
    const prevOverallStatus = task.overallStatus;
    const changes: Array<{ field: string; oldValue: unknown; newValue: unknown }> = [];
    const applyUpdate = async (manager: EntityManager) => {
      if (dto.boardColumnUuid !== undefined) {
        task.boardColumnId = await this.resolveColumnInProject(manager, dto.boardColumnUuid, task.projectId);
      }
      if (dto.title !== undefined) task.title = dto.title;
      if (dto.description !== undefined) task.description = dto.description;
      if (dto.priority !== undefined) task.priority = dto.priority;
      const prevStatus = task.overallStatus;
      if (dto.overallStatus !== undefined) task.overallStatus = dto.overallStatus;
      if (dto.recurrence !== undefined) {
        task.recurrence = dto.recurrence ? JSON.stringify(dto.recurrence) : null;
      }
      if (dto.dueDate !== undefined) {
        if (dto.dueDate !== task.dueDate) changes.push({ field: 'dueDate', oldValue: task.dueDate, newValue: dto.dueDate });
        if (!task.originalDueDate && dto.dueDate) task.originalDueDate = dto.dueDate;
        task.dueDate = dto.dueDate;
      }
      if (dto.startDate !== undefined) {
        if (dto.startDate !== task.startDate) changes.push({ field: 'startDate', oldValue: task.startDate, newValue: dto.startDate });
        if (!task.originalStartDate && dto.startDate) task.originalStartDate = dto.startDate;
        task.startDate = dto.startDate;
      }
      if (dto.projectListUuid !== undefined) {
        task.projectListId = dto.projectListUuid
          ? await this.resolveListInProject(manager, dto.projectListUuid, task.projectId)
          : null;
      }
      if (dto.parentTaskUuid !== undefined) {
        if (dto.parentTaskUuid === null || dto.parentTaskUuid === '') {
          task.parentTaskId = null;
        } else {
          const parent = await manager.findOne(Task, { where: { uuid: dto.parentTaskUuid } });
          if (!parent) ExceptionUtility.notFound('Parent Task', dto.parentTaskUuid);
          if (parent!.id === task.id) ExceptionUtility.badRequest('A task cannot be its own parent');
          // A subtask must share its parent's project (hence workspace). Without
          // this, a bulk/single reparent could inject a task under a parent in
          // another workspace's project — a cross-tenant hierarchy write.
          if (parent!.projectId !== task.projectId) {
            ExceptionUtility.forbidden('A subtask must belong to the same project as its parent');
          }
          await this.assertNoParentCycle(manager, task.id, parent!);
          task.parentTaskId = parent!.id;
        }
      }

      const saved = await manager.save(Task, task);

      for (const change of changes) {
        await this.activityService.log({
          entityType: 'task',
          entityId: saved.id,
          action: ActivityAction.Updated,
          projectId: saved.projectId,
          oldValue: { [change.field]: change.oldValue },
          newValue: { [change.field]: change.newValue },
          metadata: { field: change.field },
        });
      }

      // Recurrence: if task transitioned to DONE and has a recurrence rule, spawn next occurrence.
      if (
        prevStatus !== TaskOverallStatus.Done &&
        saved.overallStatus === TaskOverallStatus.Done &&
        saved.recurrence
      ) {
        await this.spawnRecurrence(manager, saved);
      }

      return saved;
    };
    const saved = outerManager
      ? await applyUpdate(outerManager)
      : await this.dataSource.transaction(applyUpdate);

    // Notifications: dispatched outside the per-task transaction. Standalone
    // mode has committed by here; in bulk mode the outer transaction is still
    // open, so notification/activity rows for earlier tasks survive a later
    // rollback — accepted because these are DB-insert-only side effects.
    //   - Assignee flipped to a new non-null user → ASSIGNED_TO_ME.
    //   - overallStatus changed → STATUS_CHANGED_ON_WATCHED to each watcher.
    // actorId is currently unknown at this layer; the controller doesn't
    // forward @CurrentUser through update(). That leaves these as system
    // notifications, which is still useful — the recipient sees the what.
    if (saved.assigneeId && saved.assigneeId !== prevAssigneeId) {
      await this.notifications.notifyMany([saved.assigneeId], 'ASSIGNED_TO_ME', {
        entityType: 'task',
        entityId: saved.id,
        entityUuid: saved.uuid,
        projectId: saved.projectId,
        payload: { title: saved.title },
      });
    }
    if (dto.overallStatus !== undefined && saved.overallStatus !== prevOverallStatus) {
      const watchers = await this.listWatchers(saved.uuid);
      const watcherIds = watchers.map((w) => w.id);
      if (watcherIds.length) {
        await this.notifications.notifyMany(watcherIds, 'STATUS_CHANGED_ON_WATCHED', {
          entityType: 'task',
          entityId: saved.id,
          entityUuid: saved.uuid,
          projectId: saved.projectId,
          payload: { oldStatus: prevOverallStatus, newStatus: saved.overallStatus, title: saved.title },
        });
      }
    }

    await this.audit.log({
      action: AuditAction.TaskUpdated,
      resourceType: 'Task',
      resourceUuid: saved.uuid,
      metadata: { patch: dto },
    });
    if (dto.overallStatus !== undefined && saved.overallStatus !== prevOverallStatus) {
      await this.audit.log({
        action: AuditAction.TaskStatusChanged,
        resourceType: 'Task',
        resourceUuid: saved.uuid,
        metadata: { oldStatus: prevOverallStatus, newStatus: saved.overallStatus },
      });
    }

    return saved;
  }

  private async spawnRecurrence(
    manager: DataSource['manager'],
    source: Task,
  ): Promise<void> {
    let rule: { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY'; interval: number };
    try {
      rule = JSON.parse(source.recurrence!);
    } catch {
      return;
    }
    const interval = Math.max(1, Math.floor(rule.interval || 1));
    const base = source.dueDate ? new Date(source.dueDate) : new Date();
    const next = new Date(base);
    if (rule.freq === 'DAILY') next.setDate(next.getDate() + interval);
    else if (rule.freq === 'WEEKLY') next.setDate(next.getDate() + 7 * interval);
    else if (rule.freq === 'MONTHLY') next.setMonth(next.getMonth() + interval);

    const project = await manager.findOne(Project, { where: { id: source.projectId } });
    if (!project) return;
    const taskNumber = await this.reserveNextTaskNumber(manager, project);

    // Append to the first board column (TODO-like). If the source had a column, reuse its board's first column.
    let columnId: number | null = source.boardColumnId ?? null;
    if (columnId) {
      const col = await manager.findOne(BoardColumn, { where: { id: columnId } });
      if (col) {
        const firstCol = await manager.findOne(BoardColumn, {
          where: { boardId: col.boardId },
          order: { position: 'ASC' },
        });
        columnId = firstCol?.id ?? columnId;
      }
    }

    let position = 1000;
    if (columnId) {
      const max = await manager
        .createQueryBuilder(Task, 't')
        .select('MAX(t.position)', 'max')
        .where('t.board_column_id = :id', { id: columnId })
        .getRawOne<{ max: number | null }>();
      position = (max?.max ?? 0) + 1000;
    }

    const clone = manager.create(Task, {
      projectId: source.projectId,
      boardColumnId: columnId,
      projectListId: source.projectListId ?? null,
      taskNumber,
      title: source.title,
      description: source.description ?? null,
      type: source.type,
      priority: source.priority,
      creatorId: source.creatorId ?? null,
      dueDate: next,
      startDate: null,
      position,
      parentTaskId: source.parentTaskId ?? null,
      overallStatus: TaskOverallStatus.Todo,
      recurrence: source.recurrence, // carry the rule forward
    });
    const spawned = await manager.save(Task, clone);

    await this.lifecycle.initializeLifecycle(manager, spawned);
    await this.lifecycleSync.syncTaskFromSteps(manager, spawned.id);

    await this.activityService.log({
      entityType: 'task',
      entityId: spawned.id,
      action: ActivityAction.Created,
      projectId: spawned.projectId,
      newValue: { recurrenceSpawn: true, fromTaskUuid: source.uuid },
      metadata: { recurrence: rule, sourceTaskId: source.id },
    });
  }

  async remove(uuid: string, outerManager?: EntityManager): Promise<void> {
    const task = await this.findByUuid(uuid);
    const repo = outerManager ? outerManager.getRepository(Task) : this.taskRepo;
    await repo.softRemove(task);
    // PR8: record soft-deletes in the activity log.
    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.Deleted,
      projectId: task.projectId,
      oldValue: { uuid: task.uuid, title: task.title, type: task.type },
    });
    await this.audit.log({
      action: AuditAction.TaskDeleted,
      resourceType: 'Task',
      resourceUuid: task.uuid,
      metadata: { title: task.title },
    });
  }

  // -----------------------------------------------------------------------
  // Convert to Epic
  // -----------------------------------------------------------------------
  async convertToEpic(uuid: string): Promise<Task> {
    const task = await this.findByUuid(uuid);
    if (task.type === TaskType.Epic) ExceptionUtility.badRequest('Task is already an EPIC');
    const prevType = task.type;

    const saved = await this.dataSource.transaction(async (manager) => {
      await manager.delete(TaskLifecycleStep, { taskId: task.id });

      task.type = TaskType.Epic;
      task.currentStepId = null;
      task.currentPhaseId = null;
      task.overallStatus = TaskOverallStatus.Todo;
      return manager.save(Task, task);
    });

    // PR8: record the conversion — the lifecycle steps are wiped and the type flips.
    await this.activityService.log({
      entityType: 'task',
      entityId: saved.id,
      action: ActivityAction.Updated,
      projectId: saved.projectId,
      oldValue: { type: prevType },
      newValue: { type: saved.type },
      metadata: { convertedToEpic: true },
    });

    return saved;
  }

  // -----------------------------------------------------------------------
  // Lifecycle
  // -----------------------------------------------------------------------
  async getLifecycleSteps(taskUuid: string) {
    const task = await this.findByUuid(taskUuid);
    return this.dataSource.transaction(async (manager) => {
      await this.ensureLifecycleInitialized(manager, task);
      return this.lifecycle.getGroupedLifecycle(manager, task);
    });
  }

  async transitionLifecycle(taskUuid: string, toStep: string, opts: { override?: boolean } = {}) {
    const task = await this.findByUuid(taskUuid);
    return this.dataSource.transaction(async (manager) => {
      await this.ensureLifecycleInitialized(manager, task);
      const updated = await this.lifecycle.transitionTo(manager, task, toStep, undefined, opts);
      return this.lifecycle.getGroupedLifecycle(manager, updated);
    });
  }

  /**
   * Lazy-initialize lifecycle for legacy tasks that were imported (or otherwise
   * created) without a workflowVersionId. Falls back to the project's assigned
   * workflow, or the workspace's system workflow.
   */
  private async ensureLifecycleInitialized(
    manager: import('typeorm').EntityManager,
    task: Task,
  ): Promise<void> {
    if (task.workflowVersionId) return;
    const existingRows = await manager.count(TaskLifecycleStep, { where: { taskId: task.id } });
    if (existingRows > 0) return;
    await this.lifecycle.initializeLifecycle(manager, task);
  }

  async deployTask(taskUuid: string, input: { version: string; deployedAt: Date | string }) {
    const task = await this.findByUuid(taskUuid);
    return this.dataSource.transaction(async (manager) => {
      const saved = await this.lifecycle.markDeployed(manager, task, input);
      await this.activityService.log({
        entityType: 'task',
        entityId: saved.id,
        action: ActivityAction.Deployed,
        projectId: saved.projectId,
        newValue: { version: saved.deployedVersion, deployedAt: saved.deployedAt },
      });
      return this.lifecycle.getGroupedLifecycle(manager, saved);
    });
  }

  async setCurrentDevAttempt(taskUuid: string, attempt: number) {
    const task = await this.findByUuid(taskUuid);
    return this.dataSource.transaction(async (manager) => {
      const result = await this.lifecycle.setCurrentDevAttempt(manager, task, attempt);
      await this.activityService.log({
        entityType: 'task',
        entityId: task.id,
        action: ActivityAction.LifecycleReset,
        projectId: task.projectId,
        metadata: { scope: 'phase_attempt', ...result },
      });
      return this.lifecycle.getGroupedLifecycle(manager, task);
    });
  }

  async startLifecycleStep(stepUuid: string) {
    return this.dataSource.transaction(async (manager) => {
      const saved = await this.lifecycle.startStep(manager, stepUuid);
      const task = await manager.findOneOrFail(Task, { where: { id: saved.taskId } });
      return this.lifecycle.getGroupedLifecycle(manager, task);
    });
  }

  async getLifecycleLog(taskUuid: string): Promise<TaskStatusLog[]> {
    const task = await this.findByUuid(taskUuid);
    return this.dataSource.getRepository(TaskStatusLog).find({
      where: { taskId: task.id },
      relations: { actor: true },
      order: { changedAt: 'DESC' },
    });
  }

  async updateLifecycleStep(
    stepUuid: string,
    body: { assigneeUuids?: string[]; estimatedMinutes?: number },
  ): Promise<TaskLifecycleStep> {
    const result = await this.dataSource.transaction(async (manager) => {
      const step = await manager.findOne(TaskLifecycleStep, { where: { uuid: stepUuid } });
      if (!step) ExceptionUtility.notFound('TaskLifecycleStep', stepUuid);

      const oldAssigneeIds = (step!.assigneeIds ?? []).slice();
      const oldEstimate = step!.estimatedMinutes ?? 0;

      const prevTask = await manager.findOneOrFail(Task, { where: { id: step!.taskId } });
      const prevTaskAssigneeId = prevTask.assigneeId ?? null;

      if (body.assigneeUuids !== undefined) {
        if (body.assigneeUuids.length === 0) {
          step!.assigneeIds = null;
        } else {
          const taskRow = await manager.findOneOrFail(Task, { where: { id: step!.taskId } });
          const project = await manager.findOneOrFail(Project, { where: { id: taskRow.projectId } });
          step!.assigneeIds = await this.workspaceMembers.assertAllMembers(
            body.assigneeUuids,
            project.workspaceId,
          );
        }
      }
      if (body.estimatedMinutes !== undefined) {
        step!.estimatedMinutes = body.estimatedMinutes;
      }
      const saved = await manager.save(TaskLifecycleStep, step!);

      await this.lifecycleSync.syncTaskFromSteps(manager, step!.taskId);
      const freshTask = await manager.findOneOrFail(Task, { where: { id: step!.taskId } });

      // PR8: log changes when fields actually change.
      const taskRow = await manager.findOne(Task, { where: { id: step!.taskId } });
      if (body.estimatedMinutes !== undefined && body.estimatedMinutes !== oldEstimate) {
        await this.activityService.log({
          entityType: 'task_lifecycle_step',
          entityId: saved.id,
          action: ActivityAction.Updated,
          projectId: taskRow?.projectId ?? null,
          oldValue: { estimatedMinutes: oldEstimate },
          newValue: { estimatedMinutes: saved.estimatedMinutes },
          metadata: { field: 'estimatedMinutes', workflowStepId: saved.workflowStepId, taskId: step!.taskId },
        });
      }
      const newAssigneeIds = saved.assigneeIds ?? [];
      const assigneeChanged =
        body.assigneeUuids !== undefined &&
        (oldAssigneeIds.length !== newAssigneeIds.length ||
          oldAssigneeIds.some((v, i) => v !== newAssigneeIds[i]));
      if (assigneeChanged) {
        await this.activityService.log({
          entityType: 'task_lifecycle_step',
          entityId: saved.id,
          action: ActivityAction.Assigned,
          projectId: taskRow?.projectId ?? null,
          oldValue: { assigneeIds: oldAssigneeIds },
          newValue: { assigneeIds: newAssigneeIds },
          metadata: { field: 'assigneeIds', workflowStepId: saved.workflowStepId, taskId: step!.taskId },
        });
      }

      const newlyAdded = newAssigneeIds
        .map(Number)
        .filter((id) => Number.isFinite(id) && !oldAssigneeIds.includes(String(id)));

      return { saved, freshTask, prevTaskAssigneeId, newlyAdded };
    });

    // Notify newly added step assignees (post-commit) plus the task-level
    // assignee if the sync flipped it.
    const { saved, freshTask, prevTaskAssigneeId, newlyAdded } = result;
    if (newlyAdded.length) {
      await this.notifications.notifyMany(newlyAdded, 'ASSIGNED_TO_ME', {
        entityType: 'task',
        entityId: freshTask.id,
        entityUuid: freshTask.uuid,
        projectId: freshTask.projectId,
        payload: { title: freshTask.title },
      });
    } else if (freshTask.assigneeId && freshTask.assigneeId !== prevTaskAssigneeId) {
      await this.notifications.notifyMany([freshTask.assigneeId], 'ASSIGNED_TO_ME', {
        entityType: 'task',
        entityId: freshTask.id,
        entityUuid: freshTask.uuid,
        projectId: freshTask.projectId,
        payload: { title: freshTask.title },
      });
    }

    return saved;
  }

  // -----------------------------------------------------------------------
  // Move (fractional position)
  // -----------------------------------------------------------------------
  async move(uuid: string, dto: MoveTaskDto, outerManager?: EntityManager): Promise<Task> {
    const applyMove = async (manager: EntityManager) => {
      const task = await manager.findOne(Task, { where: { uuid } });
      if (!task) ExceptionUtility.notFound('Task', uuid);

      const prevColumnId = task!.boardColumnId ?? null;
      const prevPosition = task!.position;
      const prevParentId = task!.parentTaskId ?? null;

      // Apply reparent first so sibling-scoped position math sees the new parent.
      if (dto.parentTaskUuid !== undefined) {
        if (dto.parentTaskUuid === null) {
          task!.parentTaskId = null;
        } else {
          const parent = await manager.findOne(Task, { where: { uuid: dto.parentTaskUuid } });
          if (!parent) ExceptionUtility.notFound('Parent Task', dto.parentTaskUuid);
          if (parent!.id === task!.id) {
            ExceptionUtility.badRequest('A task cannot be its own parent');
          }
          // A subtask must share its parent's project (hence workspace) — blocks
          // reparenting a task under another workspace's task via move/bulk-move.
          if (parent!.projectId !== task!.projectId) {
            ExceptionUtility.forbidden('A subtask must belong to the same project as its parent');
          }
          await this.assertNoParentCycle(manager, task!.id, parent!);
          task!.parentTaskId = parent!.id;
        }
      }

      // Board column is optional; default to the task's current column.
      if (dto.boardColumnUuid) {
        task!.boardColumnId = await this.resolveColumnInProject(manager, dto.boardColumnUuid, task!.projectId);
      }

      const beforeTask = dto.beforeUuid
        ? await manager.findOne(Task, { where: { uuid: dto.beforeUuid } })
        : null;
      const afterTask = dto.afterUuid
        ? await manager.findOne(Task, { where: { uuid: dto.afterUuid } })
        : null;

      let newPos: number;
      if (!beforeTask && !afterTask) {
        const qb = manager
          .createQueryBuilder(Task, 't')
          .select('MAX(t.position)', 'max');
        if (task!.parentTaskId != null) {
          qb.where('t.parent_task_id = :pid', { pid: task!.parentTaskId });
        } else {
          qb.where('t.parent_task_id IS NULL')
            .andWhere('t.board_column_id = :id', { id: task!.boardColumnId });
        }
        const max = await qb.getRawOne<{ max: number | null }>();
        newPos = (max?.max ?? 0) + 1000;
      } else {
        newPos = computeNewPosition(beforeTask?.position, afterTask?.position);
      }
      task!.position = newPos;

      const saved = await manager.save(Task, task!);

      if (
        prevColumnId !== saved.boardColumnId ||
        prevPosition !== saved.position ||
        prevParentId !== (saved.parentTaskId ?? null)
      ) {
        await this.activityService.log({
          entityType: 'task',
          entityId: saved.id,
          action: ActivityAction.Moved,
          projectId: saved.projectId,
          oldValue: { boardColumnId: prevColumnId, position: prevPosition, parentTaskId: prevParentId },
          newValue: { boardColumnId: saved.boardColumnId, position: saved.position, parentTaskId: saved.parentTaskId ?? null },
          metadata: { fromColumnId: prevColumnId, toColumnId: saved.boardColumnId },
        });
      }

      return saved;
    };
    return outerManager ? applyMove(outerManager) : this.dataSource.transaction(applyMove);
  }

  // Bulk operations run in a single transaction: a failure on any task rolls
  // back every earlier write in the batch. Tasks are processed in input order.
  private async findForBulk(manager: EntityManager, uuids: string[]): Promise<Task[]> {
    const found = await manager.find(Task, { where: { uuid: In(uuids) } });
    if (found.length < new Set(uuids).size) ExceptionUtility.notFound('Task');
    const order = new Map(uuids.map((u, i) => [u, i]));
    return found.sort((a, b) => (order.get(a.uuid) ?? 0) - (order.get(b.uuid) ?? 0));
  }

  /**
   * Bulk routes carry a `uuids[]` body, so the WorkspaceScopeGuard cannot anchor
   * them to a workspace — enforce membership, role, permission and allowlists here. Rejects the batch if
   * any task lives in a workspace the caller is not a member of, closing the hole
   * where any authenticated user could mutate arbitrary tasks by uuid.
   * `callerUuid` is optional so service-level callers (tests) can opt out.
   */
  private async assertBulkWorkspaceAccess(
    manager: EntityManager,
    tasks: Task[],
    callerUuid: string | undefined,
    permission?: PermissionKey,
  ): Promise<void> {
    if (!callerUuid || tasks.length === 0) return;
    const projectIds = [...new Set(tasks.map((t) => t.projectId))];
    const rows = (await manager.query(
      `SELECT DISTINCT p.workspace_id AS "workspaceId", wm.role AS role, u.email AS email
         FROM project p
         JOIN "user" u ON u.uuid = $2
         LEFT JOIN workspace_member wm ON wm.workspace_id = p.workspace_id AND wm.user_id = u.id
        WHERE p.id = ANY($1)`,
      [projectIds, callerUuid],
    )) as Array<{ workspaceId: number; role: WorkspaceRole | null; email: string }>;
    if (rows.length === 0 || rows.some((r) => !r.role)) {
      ExceptionUtility.forbidden('One or more tasks belong to a workspace you are not a member of');
    }
    for (const { workspaceId, role, email } of rows) {
      if (role === WorkspaceRole.Viewer) {
        ExceptionUtility.forbidden(`Requires ${WorkspaceRole.Member} role on this workspace (have ${role})`);
      }
      if (permission && !(await this.permissions.canByWorkspaceId(workspaceId, role!, permission))) {
        ExceptionUtility.forbidden(`Permission '${permission}' is disabled for role ${role} on this workspace`);
      }
      if (role === WorkspaceRole.Owner || role === WorkspaceRole.Admin) continue;
      const hidden = new Set(await this.allowlists.hiddenProjectIds(workspaceId, email));
      if (projectIds.some((id) => hidden.has(id))) ExceptionUtility.notFound('Task');
    }
  }

  /**
   * Reject a reparent that would create a cycle: walk up from the prospective
   * parent and fail if we reach the moving task. Bounded by a depth cap so a
   * pre-existing cycle in the data can't loop forever (it degrades to a clear
   * 400 instead of hanging the request on a held DB connection).
   */
  private async assertNoParentCycle(
    manager: EntityManager,
    taskId: number,
    parent: Task,
  ): Promise<void> {
    let cursor: Task | null = parent;
    let depth = 0;
    const MAX_DEPTH = 1000;
    while (cursor?.parentTaskId) {
      if (cursor.parentTaskId === taskId) {
        ExceptionUtility.badRequest('Cannot nest a task under one of its subtasks');
      }
      if (++depth > MAX_DEPTH) {
        ExceptionUtility.badRequest('Task hierarchy is too deep or contains a cycle');
      }
      cursor = await manager.findOne(Task, { where: { id: cursor.parentTaskId } });
    }
  }

  /**
   * Resolve a board column and assert it belongs to `projectId`. The
   * WorkspaceScopeGuard cannot anchor on boardColumnUuid, so without this a
   * member could point their task at another workspace's column (a dangling
   * cross-project pointer). Returns the column id.
   */
  private async resolveColumnInProject(
    manager: EntityManager,
    columnUuid: string,
    projectId: number,
  ): Promise<number> {
    const col = await manager.findOne(BoardColumn, {
      where: { uuid: columnUuid },
      relations: { board: true },
    });
    if (!col) ExceptionUtility.notFound('BoardColumn', columnUuid);
    if (col!.board?.projectId !== projectId) {
      ExceptionUtility.forbidden("Board column must belong to the task's project");
    }
    return col!.id;
  }

  /** Resolve a project list and assert it belongs to `projectId`. */
  private async resolveListInProject(
    manager: EntityManager,
    listUuid: string,
    projectId: number,
  ): Promise<number> {
    const list = await manager.findOne(ProjectList, { where: { uuid: listUuid } });
    if (!list) ExceptionUtility.notFound('ProjectList', listUuid);
    if (list!.projectId !== projectId) {
      ExceptionUtility.forbidden("List must belong to the task's project");
    }
    return list!.id;
  }

  async bulkUpdate(dto: BulkUpdateTasksDto, callerUuid?: string): Promise<number> {
    if (dto.uuids.length === 0) return 0;
    return this.dataSource.transaction(async (manager) => {
      const tasks = await this.findForBulk(manager, dto.uuids);
      await this.assertBulkWorkspaceAccess(manager, tasks, callerUuid, PermissionKey.TasksEdit);
      for (const task of tasks) {
        await this.update(task.uuid, dto.patch, manager);
      }
      return tasks.length;
    });
  }

  async bulkRemove(uuids: string[], callerUuid?: string): Promise<number> {
    if (uuids.length === 0) return 0;
    return this.dataSource.transaction(async (manager) => {
      const tasks = await this.findForBulk(manager, uuids);
      await this.assertBulkWorkspaceAccess(manager, tasks, callerUuid, PermissionKey.TasksDelete);
      for (const task of tasks) {
        // Reuse per-row remove so soft-delete + activity log stay consistent.
        await this.remove(task.uuid, manager);
      }
      return tasks.length;
    });
  }

  async bulkMove(dto: BulkMoveTasksDto, callerUuid?: string): Promise<number> {
    if (dto.uuids.length === 0) return 0;
    return this.dataSource.transaction(async (manager) => {
      const tasks = await this.findForBulk(manager, dto.uuids);
      await this.assertBulkWorkspaceAccess(manager, tasks, callerUuid);
      for (const task of tasks) {
        // Reuse the single-task move which handles reparent + position + cycle
        // guard + activity log.
        await this.move(task.uuid, { parentTaskUuid: dto.parentTaskUuid ?? null }, manager);
      }
      return tasks.length;
    });
  }

  async removePermanently(uuid: string): Promise<void> {
    const task = await this.taskRepo.findOne({ where: { uuid }, withDeleted: true });
    if (!task) ExceptionUtility.notFound('Task', uuid);
    if (!task!.deletedAt) {
      ExceptionUtility.badRequest('Task must be soft-deleted before permanent removal');
    }
    await this.taskRepo.delete({ id: task!.id });
  }

  // -----------------------------------------------------------------------
  // Comments
  // -----------------------------------------------------------------------
  async listComments(taskUuid: string): Promise<TaskComment[]> {
    const task = await this.findByUuid(taskUuid);
    return this.commentRepo.find({
      where: { taskId: task.id },
      relations: { author: true },
      order: { createdAt: 'ASC' },
    });
  }

  async addComment(taskUuid: string, dto: CreateCommentDto): Promise<TaskComment> {
    const task = await this.findByUuid(taskUuid);
    const author = dto.authorUuid ? await this.usersService.findByUuid(dto.authorUuid) : null;
    // PR5+PR8: persist the comment and the activity row inside a single tx so a
    // crashed log call can't leave a comment with no matching audit entry.
    const saved = await this.dataSource.transaction(async (manager) => {
      const row = await manager.save(
        TaskComment,
        manager.create(TaskComment, {
          taskId: task.id,
          authorId: author?.id ?? null,
          content: dto.content,
        }),
      );
      await this.activityService.log({
        entityType: 'task_comment',
        entityId: row.id,
        action: ActivityAction.Commented,
        actorId: author?.id ?? null,
        projectId: task.projectId,
        newValue: { taskUuid, content: row.content },
        metadata: { taskId: task.id },
      });
      return row;
    });

    // Notifications: mentions fan out to each referenced user; watchers of the
    // task also learn that a new comment landed. Dedup so a mentioned watcher
    // gets a MENTION (the stronger signal) and not a duplicate COMMENT_ON_WATCHED.
    const mentionUuids = parseMentions(saved.content);
    const mentionedUsers = mentionUuids.length
      ? await this.usersService.findByUuids(mentionUuids)
      : [];
    const memberRows = mentionedUsers.length
      ? ((await this.dataSource.query(
          `SELECT wm.user_id FROM workspace_member wm JOIN project p ON p.workspace_id = wm.workspace_id
            WHERE p.id = $1 AND wm.user_id = ANY($2)`,
          [task.projectId, mentionedUsers.map((u) => u.id)],
        )) as Array<{ user_id: number }>)
      : [];
    const mentionedIds = memberRows.map((r) => r.user_id);
    if (mentionedIds.length) {
      await this.notifications.notifyMany(mentionedIds, 'MENTION', {
        actorId: author?.id ?? null,
        entityType: 'task',
        entityId: task.id,
        entityUuid: task.uuid,
        projectId: task.projectId,
        payload: { commentUuid: saved.uuid, excerpt: saved.content.slice(0, 200) },
      });
    }

    const watchers = await this.listWatchers(task.uuid);
    const watcherIds = watchers
      .map((w) => w.id)
      .filter((id) => !mentionedIds.includes(id));
    if (watcherIds.length) {
      await this.notifications.notifyMany(watcherIds, 'COMMENT_ON_WATCHED', {
        actorId: author?.id ?? null,
        entityType: 'task',
        entityId: task.id,
        entityUuid: task.uuid,
        projectId: task.projectId,
        payload: { commentUuid: saved.uuid, excerpt: saved.content.slice(0, 200) },
      });
    }

    await this.audit.log({
      action: AuditAction.CommentCreated,
      resourceType: 'Comment',
      resourceUuid: saved.uuid,
      metadata: { taskUuid: task.uuid },
    });

    return saved;
  }

  async updateComment(uuid: string, dto: UpdateCommentDto, callerUuid?: string): Promise<TaskComment> {
    const result = await this.dataSource.transaction(async (manager) => {
      const comment = await manager.findOne(TaskComment, { where: { uuid }, relations: { author: true } });
      if (!comment) ExceptionUtility.notFound('Comment', uuid);
      if (!callerUuid || comment!.author?.uuid !== callerUuid) {
        ExceptionUtility.forbidden('You can only edit your own comments');
      }
      const oldContent = comment!.content;
      comment!.content = dto.content;
      const saved = await manager.save(TaskComment, comment!);
      const task = await manager.findOne(Task, { where: { id: saved.taskId } });
      await this.activityService.log({
        entityType: 'task_comment',
        entityId: saved.id,
        action: ActivityAction.Updated,
        actorId: saved.authorId ?? null,
        projectId: task?.projectId ?? null,
        oldValue: { content: oldContent },
        newValue: { content: saved.content },
        metadata: { taskId: saved.taskId, field: 'content' },
      });
      return saved;
    });
    await this.audit.log({
      action: AuditAction.CommentUpdated,
      resourceType: 'Comment',
      resourceUuid: result.uuid,
    });
    return result;
  }

  async removeComment(uuid: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const comment = await manager.findOne(TaskComment, { where: { uuid } });
      if (!comment) ExceptionUtility.notFound('Comment', uuid);
      await manager.softRemove(TaskComment, comment!);
      const task = await manager.findOne(Task, { where: { id: comment!.taskId } });
      await this.activityService.log({
        entityType: 'task_comment',
        entityId: comment!.id,
        action: ActivityAction.Deleted,
        actorId: comment!.authorId ?? null,
        projectId: task?.projectId ?? null,
        oldValue: { content: comment!.content },
        metadata: { taskId: comment!.taskId },
      });
    });
    await this.audit.log({
      action: AuditAction.CommentDeleted,
      resourceType: 'Comment',
      resourceUuid: uuid,
    });
  }

  // -----------------------------------------------------------------------
  // Attachments (list/delete; upload is wired in the controller via multer)
  // -----------------------------------------------------------------------
  async listAttachments(taskUuid: string): Promise<TaskAttachment[]> {
    const task = await this.findByUuid(taskUuid);
    return this.attachmentRepo.find({ where: { taskId: task.id } });
  }

  async addAttachment(
    taskUuid: string,
    data: { fileName: string; fileUrl: string; fileSize: number; mimeType: string; uploaderUuid?: string },
  ): Promise<TaskAttachment> {
    const task = await this.findByUuid(taskUuid);
    const uploader = data.uploaderUuid ? await this.usersService.findByUuid(data.uploaderUuid) : null;
    return this.attachmentRepo.save(
      this.attachmentRepo.create({
        taskId: task.id,
        uploadedById: uploader?.id ?? null,
        fileName: data.fileName,
        fileUrl: data.fileUrl,
        fileSize: data.fileSize,
        mimeType: data.mimeType,
      }),
    );
  }

  async removeAttachment(uuid: string): Promise<void> {
    const att = await this.attachmentRepo.findOne({ where: { uuid } });
    if (!att) ExceptionUtility.notFound('Attachment', uuid);
    await this.attachmentRepo.remove(att!);
    const task = await this.taskRepo.findOne({ where: { id: att!.taskId } });
    await this.activityService.log({
      entityType: 'task_attachment',
      entityId: att!.id,
      action: ActivityAction.Deleted,
      projectId: task?.projectId ?? null,
      oldValue: { fileName: att!.fileName, fileUrl: att!.fileUrl },
      metadata: { taskId: att!.taskId },
    });
  }

  // -----------------------------------------------------------------------
  // Dependencies
  // -----------------------------------------------------------------------
  async listDependencies(
    taskUuid: string,
    caller: AuthenticatedUser | undefined,
  ): Promise<{ outgoing: TaskDependency[]; incoming: TaskDependency[] }> {
    const task = await this.findByUuid(taskUuid);
    const hidden = new Set(await this.allowlists.hiddenProjectIdsFor(caller));
    const [outgoing, incoming] = await Promise.all([
      this.dependencyRepo.find({
        where: { predecessorTaskId: task.id },
        relations: { successorTask: true },
      }),
      this.dependencyRepo.find({
        where: { successorTaskId: task.id },
        relations: { predecessorTask: true },
      }),
    ]);
    return {
      outgoing: outgoing.filter((d) => d.successorTask && !hidden.has(d.successorTask.projectId)),
      incoming: incoming.filter((d) => d.predecessorTask && !hidden.has(d.predecessorTask.projectId)),
    };
  }

  async addDependency(taskUuid: string, dto: CreateDependencyDto): Promise<TaskDependency> {
    const pred = await this.findByUuid(taskUuid);
    const succ = await this.findByUuid(dto.successorUuid);
    if (pred.id === succ.id) ExceptionUtility.badRequest('A task cannot depend on itself');
    const dep = this.dependencyRepo.create({
      predecessorTaskId: pred.id,
      successorTaskId: succ.id,
      dependencyType:
        (dto.dependencyType as DependencyType | undefined) ?? DependencyType.FinishToStart,
      lagMinutes: dto.lagMinutes ?? 0,
    });
    return this.dependencyRepo.save(dep);
  }

  async removeDependency(uuid: string): Promise<void> {
    const dep = await this.dependencyRepo.findOne({ where: { uuid } });
    if (!dep) ExceptionUtility.notFound('Dependency', uuid);
    const depId = dep!.id;
    await this.dependencyRepo.remove(dep!);
    const task = await this.taskRepo.findOne({ where: { id: dep!.successorTaskId } });
    await this.activityService.log({
      entityType: 'task_dependency',
      entityId: depId,
      action: ActivityAction.Deleted,
      projectId: task?.projectId ?? null,
      oldValue: {
        predecessorTaskId: dep!.predecessorTaskId,
        successorTaskId: dep!.successorTaskId,
        dependencyType: dep!.dependencyType,
      },
    });
  }

  // -----------------------------------------------------------------------
  // Checklists
  // -----------------------------------------------------------------------
  async listChecklists(taskUuid: string): Promise<(TaskChecklist & { items: ChecklistItem[] })[]> {
    const task = await this.findByUuid(taskUuid);
    const checklists = await this.checklistRepo.find({
      where: { taskId: task.id },
      order: { position: 'ASC' },
    });
    if (checklists.length === 0) return [];

    // PR10: batch-load every item across every checklist in a single query, then
    // group them. Avoids 1 + N round-trips on task-detail reads.
    const allItems = await this.checklistItemRepo.find({
      where: { checklistId: In(checklists.map((c) => c.id)) },
      relations: { assignee: true },
      order: { position: 'ASC' },
    });
    const itemsByChecklist = new Map<number, ChecklistItem[]>();
    for (const item of allItems) {
      const arr = itemsByChecklist.get(item.checklistId) ?? [];
      arr.push(item);
      itemsByChecklist.set(item.checklistId, arr);
    }
    return checklists.map((cl) =>
      Object.assign(cl, { items: itemsByChecklist.get(cl.id) ?? [] }),
    ) as (TaskChecklist & { items: ChecklistItem[] })[];
  }

  async addChecklist(taskUuid: string, dto: CreateChecklistDto): Promise<TaskChecklist> {
    const task = await this.findByUuid(taskUuid);
    const max = await this.checklistRepo
      .createQueryBuilder('c')
      .select('MAX(c.position)', 'max')
      .where('c.task_id = :id', { id: task.id })
      .getRawOne<{ max: number | null }>();
    return this.checklistRepo.save(
      this.checklistRepo.create({
        taskId: task.id,
        name: dto.name,
        position: (max?.max ?? 0) + 1,
      }),
    );
  }

  async removeChecklist(uuid: string): Promise<void> {
    const cl = await this.checklistRepo.findOne({ where: { uuid } });
    if (!cl) ExceptionUtility.notFound('Checklist', uuid);
    await this.checklistRepo.remove(cl!);
    const task = await this.taskRepo.findOne({ where: { id: cl!.taskId } });
    await this.activityService.log({
      entityType: 'task_checklist',
      entityId: cl!.id,
      action: ActivityAction.Deleted,
      projectId: task?.projectId ?? null,
      oldValue: { name: cl!.name },
      metadata: { taskId: cl!.taskId },
    });
  }

  async addChecklistItem(checklistUuid: string, dto: CreateChecklistItemDto): Promise<ChecklistItem> {
    const cl = await this.checklistRepo.findOne({ where: { uuid: checklistUuid } });
    if (!cl) ExceptionUtility.notFound('Checklist', checklistUuid);
    const assignee = dto.assigneeUuid ? await this.usersService.findByUuid(dto.assigneeUuid) : null;
    const max = await this.checklistItemRepo
      .createQueryBuilder('i')
      .select('MAX(i.position)', 'max')
      .where('i.checklist_id = :id', { id: cl!.id })
      .getRawOne<{ max: number | null }>();
    return this.checklistItemRepo.save(
      this.checklistItemRepo.create({
        checklistId: cl!.id,
        name: dto.name,
        assigneeId: assignee?.id ?? null,
        position: (max?.max ?? 0) + 1,
      }),
    );
  }

  async updateChecklistItem(uuid: string, dto: UpdateChecklistItemDto): Promise<ChecklistItem> {
    const item = await this.checklistItemRepo.findOne({ where: { uuid } });
    if (!item) ExceptionUtility.notFound('ChecklistItem', uuid);
    if (dto.name !== undefined) item!.name = dto.name;
    if (dto.resolved !== undefined) item!.resolved = dto.resolved;
    if (dto.assigneeUuid !== undefined) {
      if (dto.assigneeUuid === null || dto.assigneeUuid === '') {
        item!.assigneeId = null;
      } else {
        const user = await this.usersService.findByUuid(dto.assigneeUuid);
        item!.assigneeId = user.id;
      }
    }
    return this.checklistItemRepo.save(item!);
  }

  async removeChecklistItem(uuid: string): Promise<void> {
    const item = await this.checklistItemRepo.findOne({ where: { uuid } });
    if (!item) ExceptionUtility.notFound('ChecklistItem', uuid);
    await this.checklistItemRepo.remove(item!);
    const cl = await this.checklistRepo.findOne({ where: { id: item!.checklistId } });
    const task = cl ? await this.taskRepo.findOne({ where: { id: cl.taskId } }) : null;
    await this.activityService.log({
      entityType: 'checklist_item',
      entityId: item!.id,
      action: ActivityAction.Deleted,
      projectId: task?.projectId ?? null,
      oldValue: { name: item!.name, resolved: item!.resolved },
      metadata: { checklistId: item!.checklistId, taskId: task?.id ?? null },
    });
  }

  // -----------------------------------------------------------------------
  // Relationships (linked tasks — bidirectional, non-blocking)
  // -----------------------------------------------------------------------
  async listRelationships(
    taskUuid: string,
    caller: AuthenticatedUser | undefined,
  ): Promise<Array<{ uuid: string; kind: 'RELATES_TO' | 'DUPLICATES'; label: string | null; task: Task }>> {
    const task = await this.findByUuid(taskUuid);
    const hidden = new Set(await this.allowlists.hiddenProjectIdsFor(caller));
    const [asSource, asTarget] = await Promise.all([
      this.relationshipRepo.find({
        where: { sourceTaskId: task.id },
        relations: { targetTask: true },
      }),
      this.relationshipRepo.find({
        where: { targetTaskId: task.id },
        relations: { sourceTask: true },
      }),
    ]);
    return [
      ...asSource.map((r) => ({ uuid: r.uuid, kind: r.kind, label: r.label ?? null, task: r.targetTask })),
      ...asTarget.map((r) => ({ uuid: r.uuid, kind: r.kind, label: r.label ?? null, task: r.sourceTask })),
    ].filter((r) => r.task && !hidden.has(r.task.projectId));
  }

  async addRelationship(taskUuid: string, dto: CreateRelationshipDto): Promise<TaskRelationship> {
    const source = await this.findByUuid(taskUuid);
    const target = await this.findByUuid(dto.targetTaskUuid);
    if (source.id === target.id) ExceptionUtility.badRequest('Cannot link a task to itself');

    // Normalize: always store smaller id as source to avoid duplicate pairs
    const [sId, tId] = source.id < target.id ? [source.id, target.id] : [target.id, source.id];
    const kind = dto.kind ?? 'RELATES_TO';

    const existing = await this.relationshipRepo.findOne({
      where: { sourceTaskId: sId, targetTaskId: tId, kind },
    });
    if (existing) return existing;

    return this.relationshipRepo.save(
      this.relationshipRepo.create({
        sourceTaskId: sId,
        targetTaskId: tId,
        kind,
        label: dto.label ?? null,
      }),
    );
  }

  async removeRelationship(uuid: string): Promise<void> {
    const rel = await this.relationshipRepo.findOne({ where: { uuid } });
    if (!rel) ExceptionUtility.notFound('Relationship', uuid);
    const relId = rel!.id;
    await this.relationshipRepo.remove(rel!);
    const task = await this.taskRepo.findOne({ where: { id: rel!.sourceTaskId } });
    await this.activityService.log({
      entityType: 'task_relationship',
      entityId: relId,
      action: ActivityAction.Deleted,
      projectId: task?.projectId ?? null,
      oldValue: {
        sourceTaskId: rel!.sourceTaskId,
        targetTaskId: rel!.targetTaskId,
        label: rel!.label,
      },
    });
  }

  // -----------------------------------------------------------------------
  // Watchers
  // -----------------------------------------------------------------------
  async listWatchers(taskUuid: string): Promise<User[]> {
    const task = await this.findByUuid(taskUuid);
    const rows = await this.watcherRepo.find({
      where: { taskId: task.id },
      relations: { user: true },
    });
    return rows.map((r) => r.user);
  }

  async addWatcher(taskUuid: string, userUuid: string): Promise<User> {
    const task = await this.findByUuid(taskUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const project = await this.dataSource.getRepository(Project).findOneOrFail({ where: { id: task.projectId } });
    await this.workspaceMembers.assertAllMembers([userUuid], project.workspaceId);

    const existing = await this.watcherRepo.findOne({
      where: { taskId: task.id, userId: user.id },
      withDeleted: true,
    });
    if (existing) {
      // Restore if soft-deleted, otherwise no-op
      if (existing.deletedAt) {
        existing.deletedAt = null;
        await this.watcherRepo.save(existing);
      }
      return user;
    }

    await this.watcherRepo.save(
      this.watcherRepo.create({ taskId: task.id, userId: user.id }),
    );
    return user;
  }

  async removeWatcher(taskUuid: string, userUuid: string): Promise<void> {
    const task = await this.findByUuid(taskUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const watcher = await this.watcherRepo.findOne({
      where: { taskId: task.id, userId: user.id },
    });
    if (watcher) {
      await this.watcherRepo.softRemove(watcher);
      await this.activityService.log({
        entityType: 'task_watcher',
        entityId: watcher.id,
        action: ActivityAction.Deleted,
        projectId: task.projectId,
        oldValue: { userId: user.id },
        metadata: { taskId: task.id, userUuid },
      });
    }
  }
}
