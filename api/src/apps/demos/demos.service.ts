import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import type { AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { DemoSession } from '@/data-service/entities/demo/demo-session.entity';
import { DemoSessionTask } from '@/data-service/entities/demo/demo-session-task.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ActivityService } from '@/apps/activity/activity.service';
import { ActivityAction } from '@/common/enums/domain.enums';
import { CreateDemoSessionDto } from './dtos/request-dtos/create-demo-session.dto';
import { ListDemoSessionsDto } from './dtos/request-dtos/list-demo-sessions.dto';
import {
  DemoSessionDetailDto,
  DemoSessionSummaryDto,
  DemoSessionTaskDto,
  PagedDemoSessionsDto,
} from './dtos/response-dtos/demo-session.dto';

@Injectable()
export class DemosService {
  constructor(
    @InjectRepository(DemoSession) private readonly sessionRepo: Repository<DemoSession>,
    @InjectRepository(DemoSessionTask) private readonly sessionTaskRepo: Repository<DemoSessionTask>,
    @InjectRepository(Project) private readonly projectRepo: Repository<Project>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly activityService: ActivityService,
    private readonly allowlists: AllowlistsService,
  ) {}

  async concludeSession(dto: CreateDemoSessionDto): Promise<DemoSessionDetailDto> {
    if (!dto.tasks || dto.tasks.length === 0) {
      ExceptionUtility.badRequest('At least one task is required');
    }
    const taskUuids = dto.tasks.map((t) => t.taskUuid);
    if (new Set(taskUuids).size !== taskUuids.length) {
      ExceptionUtility.badRequest('Duplicate task in tasks list');
    }

    return this.dataSource.transaction(async (manager) => {
      const project = await manager.findOne(Project, { where: { uuid: dto.projectUuid } });
      if (!project) ExceptionUtility.notFound('Project', dto.projectUuid);

      const concludedBy = await manager.findOne(User, { where: { uuid: dto.concludedByUuid } });
      if (!concludedBy) ExceptionUtility.notFound('User', dto.concludedByUuid);

      const tasks = await manager.find(Task, { where: { uuid: In(taskUuids) } });
      if (tasks.length !== taskUuids.length) {
        ExceptionUtility.badRequest('One or more tasks not found');
      }
      for (const t of tasks) {
        if (t.projectId !== project!.id) {
          ExceptionUtility.badRequest('All tasks must belong to the chosen project');
        }
      }
      const taskByUuid = new Map(tasks.map((t) => [t.uuid, t]));
      const orderedTasks = taskUuids.map((u) => taskByUuid.get(u)!);

      const heldAt = dto.heldAt ? new Date(dto.heldAt) : new Date();
      const total = dto.totalDurationMinutes;

      const durations = this.computeDurations(
        dto.tasks.map((t) => (typeof t.durationMinutes === 'number' ? t.durationMinutes : null)),
        total,
      );

      const session = await manager.save(
        DemoSession,
        manager.create(DemoSession, {
          projectId: project!.id,
          title: dto.title,
          heldAt,
          totalDurationMinutes: total,
          sessionNote: dto.sessionNote ?? null,
          concludedById: concludedBy!.id,
          concludedAt: new Date(),
        }),
      );

      const taskDtos: DemoSessionTaskDto[] = [];

      for (let i = 0; i < orderedTasks.length; i++) {
        const task = orderedTasks[i];
        const inputRow = dto.tasks[i];
        const minutes = durations[i];

        const startTime = new Date(heldAt.getTime());
        const endTime = new Date(startTime.getTime() + minutes * 60_000);

        const timeEntry = await manager.save(
          TimeEntry,
          manager.create(TimeEntry, {
            taskId: task.id,
            userId: concludedBy!.id,
            category: 'demo',
            lifecycleStepKey: null,
            description: dto.sessionNote ?? null,
            startTime,
            endTime,
            durationMinutes: minutes,
            isManual: true,
          }),
        );

        let comment: TaskComment | null = null;
        const noteTrimmed = (inputRow.note ?? '').trim();
        if (noteTrimmed) {
          comment = await manager.save(
            TaskComment,
            manager.create(TaskComment, {
              taskId: task.id,
              authorId: concludedBy!.id,
              content: noteTrimmed,
            }),
          );
        }

        const sessionTask = await manager.save(
          DemoSessionTask,
          manager.create(DemoSessionTask, {
            demoSessionId: session.id,
            taskId: task.id,
            durationMinutes: minutes,
            taskNote: noteTrimmed || null,
            timeEntryId: timeEntry.id,
            taskCommentId: comment?.id ?? null,
          }),
        );

        await this.activityService.log({
          entityType: 'task',
          entityId: task.id,
          action: ActivityAction.Updated,
          actorId: concludedBy!.id,
          projectId: project!.id,
          oldValue: null,
          newValue: `Demoed in: ${dto.title} (${minutes}m)`,
        });

        taskDtos.push({
          uuid: sessionTask.uuid,
          taskUuid: task.uuid,
          taskTitle: task.title,
          durationMinutes: minutes,
          taskNote: noteTrimmed || null,
          timeEntryUuid: timeEntry.uuid,
          taskCommentUuid: comment?.uuid ?? null,
        });
      }

      return this.toDetailDto(session, project!, concludedBy!, taskDtos);
    });
  }

  async getByUuid(uuid: string): Promise<DemoSessionDetailDto> {
    const session = await this.sessionRepo.findOne({
      where: { uuid },
      relations: { project: true, concludedBy: true },
    });
    if (!session) ExceptionUtility.notFound('DemoSession', uuid);

    const sessionTasks = await this.sessionTaskRepo.find({
      where: { demoSessionId: session!.id },
      relations: { task: true, timeEntry: true, taskComment: true },
      order: { createdAt: 'ASC' },
    });

    const taskDtos: DemoSessionTaskDto[] = sessionTasks.map((st) => ({
      uuid: st.uuid,
      taskUuid: st.task.uuid,
      taskTitle: st.task.title,
      durationMinutes: st.durationMinutes,
      taskNote: st.taskNote ?? null,
      timeEntryUuid: st.timeEntry?.uuid ?? null,
      taskCommentUuid: st.taskComment?.uuid ?? null,
    }));

    return this.toDetailDto(session!, session!.project, session!.concludedBy ?? null, taskDtos);
  }

  async list(dto: ListDemoSessionsDto, callerUuid?: string, caller?: AuthenticatedUser): Promise<PagedDemoSessionsDto> {
    if (callerUuid) await this.assertMembership(callerUuid, dto.workspaceUuid);

    const page = dto.page ?? 1;
    const pageSize = dto.pageSize ?? 20;

    const qb = this.sessionRepo
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.project', 'project')
      .leftJoinAndSelect('s.concludedBy', 'concludedBy')
      .innerJoin('project.workspace', 'workspace')
      .andWhere('workspace.uuid = :wu', { wu: dto.workspaceUuid });

    const hidden = await this.allowlists.hiddenProjectIdsFor(caller);
    if (hidden.length > 0) qb.andWhere('project.id NOT IN (:...hidden)', { hidden });
    if (dto.projectUuid) qb.andWhere('project.uuid = :pu', { pu: dto.projectUuid });
    if (dto.concludedByUuid) qb.andWhere('concludedBy.uuid = :cu', { cu: dto.concludedByUuid });
    if (dto.dateFrom) qb.andWhere('s.heldAt >= :df', { df: dto.dateFrom });
    if (dto.dateTo) qb.andWhere('s.heldAt <= :dt', { dt: dto.dateTo });

    qb.orderBy('s.heldAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [sessions, total] = await qb.getManyAndCount();

    const sessionIds = sessions.map((s) => s.id);
    let countBySessionId = new Map<number, number>();
    if (sessionIds.length > 0) {
      const counts = await this.sessionTaskRepo
        .createQueryBuilder('st')
        .select('st.demo_session_id', 'sessionId')
        .addSelect('COUNT(*)', 'count')
        .where('st.demo_session_id IN (:...ids)', { ids: sessionIds })
        .groupBy('st.demo_session_id')
        .getRawMany<{ sessionId: number; count: string }>();
      countBySessionId = new Map(counts.map((c) => [Number(c.sessionId), Number(c.count)]));
    }

    const items: DemoSessionSummaryDto[] = sessions.map((s) => ({
      uuid: s.uuid,
      projectUuid: s.project.uuid,
      projectName: s.project.name,
      title: s.title,
      heldAt: s.heldAt.toISOString(),
      totalDurationMinutes: s.totalDurationMinutes,
      taskCount: countBySessionId.get(s.id) ?? 0,
      concludedByUuid: s.concludedBy?.uuid ?? null,
      concludedByName: s.concludedBy
        ? `${s.concludedBy.firstName} ${s.concludedBy.lastName}`.trim()
        : null,
      concludedAt: s.concludedAt.toISOString(),
    }));

    return { items, total, page, pageSize };
  }

  async remove(uuid: string): Promise<void> {
    return this.dataSource.transaction(async (manager) => {
      const session = await manager.findOne(DemoSession, {
        where: { uuid },
        relations: { project: true },
      });
      if (!session) ExceptionUtility.notFound('DemoSession', uuid);

      const sessionTasks = await manager.find(DemoSessionTask, {
        where: { demoSessionId: session!.id },
      });

      for (const st of sessionTasks) {
        if (st.timeEntryId) {
          await manager.delete(TimeEntry, { id: st.timeEntryId });
        }
        if (st.taskCommentId) {
          await manager.softDelete(TaskComment, { id: st.taskCommentId });
        }

        await this.activityService.log({
          entityType: 'task',
          entityId: st.taskId,
          action: ActivityAction.Updated,
          projectId: session!.projectId,
          oldValue: `Demoed in: ${session!.title}`,
          newValue: null,
        });
      }

      await manager.delete(DemoSessionTask, { demoSessionId: session!.id });
      await manager.delete(DemoSession, { id: session!.id });
    });
  }

  // Defense-in-depth: the WorkspaceScopeGuard already enforces membership for
  // the list route via the workspaceUuid query param, but a future route change
  // could silently drop that. Keep the same assertion in the service layer.
  // Skipped when no caller is provided (internal calls / unit tests).
  private async assertMembership(callerUuid: string, workspaceUuid: string): Promise<void> {
    const user = await this.userRepo.findOne({ where: { uuid: callerUuid } });
    if (!user) ExceptionUtility.forbidden('Not a member of this workspace');

    const workspaceRows = (await this.dataSource.query(
      `SELECT id FROM workspace WHERE uuid = $1 LIMIT 1`,
      [workspaceUuid],
    )) as Array<{ id: number }>;
    if (workspaceRows.length === 0) ExceptionUtility.forbidden('Not a member of this workspace');

    const rows = await this.dataSource.query(
      `SELECT 1 FROM workspace_member WHERE user_id = $1 AND workspace_id = $2 LIMIT 1`,
      [user!.id, workspaceRows[0].id],
    );
    if (rows.length === 0) ExceptionUtility.forbidden('Not a member of this workspace');
  }

  private computeDurations(overrides: Array<number | null>, total: number): number[] {
    const n = overrides.length;
    if (n === 0) return [];

    const overrideValues = overrides.filter((o): o is number => o !== null);
    const overrideSum = overrideValues.reduce((acc, v) => acc + v, 0);
    const defaultsCount = n - overrideValues.length;

    const result: number[] = new Array(n);

    if (defaultsCount === 0) {
      for (let i = 0; i < n; i++) result[i] = Math.max(1, Math.floor(overrides[i]!));
      return result;
    }

    const remainingForDefaults = Math.max(defaultsCount, total - overrideSum);
    const baseShare = Math.max(1, Math.floor(remainingForDefaults / defaultsCount));

    let lastDefaultIndex = -1;
    for (let i = n - 1; i >= 0; i--) {
      if (overrides[i] === null) {
        lastDefaultIndex = i;
        break;
      }
    }

    for (let i = 0; i < n; i++) {
      if (overrides[i] !== null) {
        result[i] = Math.max(1, Math.floor(overrides[i]!));
        continue;
      }
      if (i === lastDefaultIndex) {
        const remainder = remainingForDefaults - baseShare * (defaultsCount - 1);
        result[i] = Math.max(1, remainder);
      } else {
        result[i] = baseShare;
      }
    }

    return result;
  }

  private toDetailDto(
    session: DemoSession,
    project: Project,
    concludedBy: User | null,
    taskDtos: DemoSessionTaskDto[],
  ): DemoSessionDetailDto {
    return {
      uuid: session.uuid,
      projectUuid: project.uuid,
      projectName: project.name,
      title: session.title,
      heldAt: session.heldAt.toISOString(),
      totalDurationMinutes: session.totalDurationMinutes,
      sessionNote: session.sessionNote ?? null,
      taskCount: taskDtos.length,
      concludedByUuid: concludedBy?.uuid ?? null,
      concludedByName: concludedBy
        ? `${concludedBy.firstName} ${concludedBy.lastName}`.trim()
        : null,
      concludedAt: session.concludedAt.toISOString(),
      tasks: taskDtos,
    };
  }
}
