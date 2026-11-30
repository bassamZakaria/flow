import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import type { AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import {
  CreateManualEntryDto,
  EstimatesVsActualsDto,
  ListTimeEntriesDto,
  ReportSummaryDto,
  StartTimerDto,
  TimesheetWeeklyDto,
  UpdateTimeEntryDto,
} from './dtos/time-entry.dto';

@Injectable()
export class TimeTrackingService {
  constructor(
    @InjectRepository(TimeEntry) private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly allowlists: AllowlistsService,
  ) {}

  private async resolveRefs(dto: { taskUuid: string; userUuid: string }) {
    const task = await this.taskRepo.findOne({ where: { uuid: dto.taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', dto.taskUuid);
    const user = await this.userRepo.findOne({ where: { uuid: dto.userUuid } });
    if (!user) ExceptionUtility.notFound('User', dto.userUuid);
    return { task: task!, user: user! };
  }

  async startTimer(dto: StartTimerDto): Promise<TimeEntry> {
    const refs = await this.resolveRefs(dto);
    // Stop + insert in one transaction so two concurrent startTimer calls cannot
    // both observe "no running timer" and each insert a new row. A partial unique
    // index on (user_id) WHERE end_time IS NULL would add defence-in-depth.
    return this.dataSource.transaction(async (manager) => {
      const open = await manager.find(TimeEntry, {
        where: { userId: refs.user.id, endTime: IsNull() },
      });
      for (const o of open) {
        o.endTime = new Date();
        o.durationMinutes = Math.max(
          1,
          Math.round((o.endTime.getTime() - new Date(o.startTime).getTime()) / 60000),
        );
        await manager.save(TimeEntry, o);
      }

      const entry = manager.create(TimeEntry, {
        taskId: refs.task.id,
        lifecycleStepKey: dto.lifecycleStepKey ?? null,
        category: dto.category ?? null,
        userId: refs.user.id,
        description: dto.description ?? null,
        startTime: new Date(),
        endTime: null,
        isManual: false,
      });
      return manager.save(TimeEntry, entry);
    });
  }

  async stopTimer(uuid: string, callerUuid?: string): Promise<TimeEntry> {
    // PR5: wrap the concurrency guard + write in one transaction so two
    // concurrent stopTimer calls can't both observe endTime === null and
    // each set it.
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(TimeEntry, { where: { uuid }, relations: { user: true } });
      if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
      // Only the entry's owner may stop it (matches update/remove). Use optional
      // chaining so a null owner (e.g. a soft-deleted user) denies rather than
      // slips past the check.
      if (callerUuid && entry!.user?.uuid !== callerUuid) {
        ExceptionUtility.forbidden('You can only stop your own timer');
      }
      if (entry!.endTime) ExceptionUtility.conflict('Timer is already stopped');
      entry!.endTime = new Date();
      entry!.durationMinutes = Math.max(
        1,
        Math.round((entry!.endTime.getTime() - new Date(entry!.startTime).getTime()) / 60000),
      );
      return manager.save(TimeEntry, entry!);
    });
  }

  async createManual(dto: CreateManualEntryDto): Promise<TimeEntry> {
    if (new Date(dto.endTime) <= new Date(dto.startTime)) {
      ExceptionUtility.badRequest('endTime must be after startTime');
    }
    const refs = await this.resolveRefs(dto);
    const entry = this.entryRepo.create({
      taskId: refs.task.id,
      lifecycleStepKey: dto.lifecycleStepKey ?? null,
      category: dto.category ?? null,
      userId: refs.user.id,
      description: dto.description ?? null,
      startTime: new Date(dto.startTime),
      endTime: new Date(dto.endTime),
      isManual: true,
      durationMinutes: Math.max(
        1,
        Math.round((new Date(dto.endTime).getTime() - new Date(dto.startTime).getTime()) / 60000),
      ),
    });
    return this.entryRepo.save(entry);
  }

  async update(uuid: string, dto: UpdateTimeEntryDto, callerUserUuid?: string): Promise<TimeEntry> {
    return this.dataSource.transaction(async (manager) => {
      const entry = await manager.findOne(TimeEntry, { where: { uuid }, relations: { user: true } });
      if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
      if (callerUserUuid && entry!.user?.uuid !== callerUserUuid) {
        ExceptionUtility.forbidden('You may only modify your own time entries');
      }
      if (dto.description !== undefined) entry!.description = dto.description;
      if (dto.startTime) entry!.startTime = new Date(dto.startTime);
      if (dto.endTime) entry!.endTime = new Date(dto.endTime);
      if (entry!.endTime && entry!.startTime) {
        entry!.durationMinutes = Math.max(
          1,
          Math.round((entry!.endTime.getTime() - new Date(entry!.startTime).getTime()) / 60000),
        );
      }
      return manager.save(TimeEntry, entry!);
    });
  }

  async remove(uuid: string, callerUserUuid?: string): Promise<void> {
    const entry = await this.entryRepo.findOne({ where: { uuid }, relations: { user: true } });
    if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
    if (callerUserUuid && entry!.user?.uuid !== callerUserUuid) {
      ExceptionUtility.forbidden('You may only delete your own time entries');
    }
    await this.entryRepo.remove(entry!);
  }

  async findRunningForUser(userUuid: string): Promise<TimeEntry | null> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);
    return this.entryRepo.findOne({
      where: { userId: user!.id, endTime: IsNull() },
      relations: { task: true },
      order: { startTime: 'DESC' },
    });
  }

  private async scope(caller?: AuthenticatedUser): Promise<{ workspaceId: number; hidden: number[] }> {
    if (!caller?.workspaceId) ExceptionUtility.forbidden('This request is not tied to a workspace');
    return { workspaceId: caller!.workspaceId!, hidden: await this.allowlists.hiddenProjectIdsFor(caller) };
  }

  async list(dto: ListTimeEntriesDto, caller?: AuthenticatedUser): Promise<{
    items: TimeEntry[];
    meta: { page: number; pageSize: number; total: number };
  }> {
    // Build where conditions. Resolve UUIDs to IDs first to avoid
    // query-builder join issues with getManyAndCount + orderBy.
    const { workspaceId, hidden } = await this.scope(caller);
    const where: Record<string, unknown> = {
      task: { project: { workspaceId, ...(hidden.length > 0 ? { id: Not(In(hidden)) } : {}) } },
    };

    if (dto.taskUuid) {
      const task = await this.taskRepo.findOne({ where: { uuid: dto.taskUuid } });
      if (task) where.taskId = task.id;
      else return { items: [], meta: { page: dto.page, pageSize: dto.pageSize, total: 0 } };
    }
    if (dto.userUuid) {
      const user = await this.userRepo.findOne({ where: { uuid: dto.userUuid } });
      if (user) where.userId = user.id;
      else return { items: [], meta: { page: dto.page, pageSize: dto.pageSize, total: 0 } };
    }

    const [rows, total] = await this.entryRepo.findAndCount({
      where,
      relations: { task: { project: true }, user: true },
      order: { startTime: 'DESC' },
      skip: dto.skip,
      take: dto.take,
    });

    // Drop entries whose task belongs to a soft-deleted project.
    const items = rows.filter((e) => !e.task?.project?.deletedAt);

    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async reportSummary(dto: ReportSummaryDto, caller?: AuthenticatedUser): Promise<{ totalMinutes: number; byGroup: Array<{ key: string; minutes: number }> }> {
    const { workspaceId, hidden } = await this.scope(caller);
    const qb = this.entryRepo.createQueryBuilder('e')
      .innerJoin('e.task', 't')
      .innerJoin('t.project', 'p')
      .where('p.workspace_id = :workspaceId', { workspaceId });
    if (hidden.length > 0) qb.andWhere('p.id NOT IN (:...hidden)', { hidden });
    if (dto.from) qb.andWhere('e.start_time >= :from', { from: dto.from });
    if (dto.to) qb.andWhere('e.start_time <= :to', { to: dto.to });

    const entries = await qb.getMany();
    const totalMinutes = entries.reduce((acc, e) => acc + (e.durationMinutes ?? 0), 0);

    const groupBy = dto.groupBy ?? 'task';
    const grouped = new Map<string, number>();
    for (const e of entries) {
      let key: string;
      if (groupBy === 'task') key = String(e.taskId);
      else if (groupBy === 'user') key = String(e.userId);
      else key = new Date(e.startTime).toISOString().slice(0, 10);
      grouped.set(key, (grouped.get(key) ?? 0) + (e.durationMinutes ?? 0));
    }

    return {
      totalMinutes,
      byGroup: Array.from(grouped.entries()).map(([key, minutes]) => ({ key, minutes })),
    };
  }

  async estimatesVsActuals(dto: EstimatesVsActualsDto, caller?: AuthenticatedUser): Promise<{
    items: Array<{
      taskId: number;
      taskUuid: string;
      taskTitle: string;
      taskNumber: number;
      projectKey: string;
      estimatedMinutes: number;
      actualMinutes: number;
      variance: number;
      variancePercent: number | null;
    }>;
    totals: { estimatedMinutes: number; actualMinutes: number; variance: number; variancePercent: number | null };
  }> {
    const { workspaceId, hidden } = await this.scope(caller);
    const taskQb = this.taskRepo.createQueryBuilder('t')
      .leftJoinAndSelect('t.project', 'p')
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.workspace_id = :workspaceId', { workspaceId });
    if (hidden.length > 0) taskQb.andWhere('p.id NOT IN (:...hidden)', { hidden });

    if (dto.projectUuid) {
      const project = await this.dataSource.getRepository(Project).findOne({ where: { uuid: dto.projectUuid } });
      if (project) taskQb.andWhere('t.project_id = :pid', { pid: project.id });
    }

    // Only tasks with some estimate or logged time
    taskQb.andWhere('t.estimated_total_minutes > 0');
    const tasksWithEstimates = await taskQb.getMany();

    // Get actual time per task
    const entryQb = this.entryRepo.createQueryBuilder('e')
      .innerJoin('e.task', 't')
      .innerJoin('t.project', 'p')
      .where('p.workspace_id = :workspaceId', { workspaceId })
      .select('e.task_id', 'taskId')
      .addSelect('COALESCE(SUM(e.duration_minutes), 0)', 'total')
      .groupBy('e.task_id');

    if (dto.from) entryQb.andWhere('e.start_time >= :from', { from: dto.from });
    if (dto.to) entryQb.andWhere('e.start_time <= :to', { to: dto.to });

    const actuals: Array<{ taskId: number; total: number }> = await entryQb.getRawMany();
    const actualMap = new Map(actuals.map((a) => [a.taskId, Number(a.total)]));

    const items = tasksWithEstimates.map((t) => {
      const estimated = t.estimatedTotalMinutes ?? 0;
      const actual = actualMap.get(t.id) ?? 0;
      const variance = actual - estimated;
      return {
        taskId: t.id,
        taskUuid: t.uuid,
        taskTitle: t.title,
        taskNumber: t.taskNumber,
        projectKey: (t as any).project?.key ?? '',
        estimatedMinutes: estimated,
        actualMinutes: actual,
        variance,
        variancePercent: estimated > 0 ? Math.round((variance / estimated) * 100) : null,
      };
    });

    const totals = items.reduce(
      (acc, i) => ({
        estimatedMinutes: acc.estimatedMinutes + i.estimatedMinutes,
        actualMinutes: acc.actualMinutes + i.actualMinutes,
        variance: acc.variance + i.variance,
        variancePercent: null as number | null,
      }),
      { estimatedMinutes: 0, actualMinutes: 0, variance: 0, variancePercent: null as number | null },
    );
    totals.variancePercent = totals.estimatedMinutes > 0
      ? Math.round((totals.variance / totals.estimatedMinutes) * 100)
      : null;

    return { items, totals };
  }

  async timesheetWeekly(dto: TimesheetWeeklyDto, caller?: AuthenticatedUser): Promise<{
    weekStart: string;
    weekEnd: string;
    days: string[];
    members: Array<{
      userId: number;
      userUuid: string;
      firstName: string;
      lastName: string;
      email: string;
      avatarUrl: string | null;
      daily: Record<string, number>;
      total: number;
      entries: Array<{
        uuid: string;
        taskId: number;
        taskTitle: string;
        taskNumber: number;
        projectKey: string;
        description: string | null;
        date: string;
        durationMinutes: number;
        isManual: boolean;
        startTime: string;
        endTime: string | null;
      }>;
    }>;
    dailyTotals: Record<string, number>;
    grandTotal: number;
  }> {
    const toLocalDate = (dt: Date) => {
      const yy = dt.getFullYear();
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const dd = String(dt.getDate()).padStart(2, '0');
      return `${yy}-${mm}-${dd}`;
    };

    // Parse weekStart as local date regardless of timezone
    const inputDate = dto.weekStart instanceof Date ? dto.weekStart : new Date(dto.weekStart);
    const weekStart = new Date(
      inputDate.getFullYear(),
      inputDate.getMonth(),
      inputDate.getDate(),
    );
    if (isNaN(weekStart.getTime())) {
      ExceptionUtility.badRequest('Invalid weekStart');
    }
    const day = weekStart.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    weekStart.setDate(weekStart.getDate() + diff);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    const days: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      days.push(toLocalDate(d));
    }

    const { workspaceId, hidden } = await this.scope(caller);
    const qb = this.entryRepo.createQueryBuilder('e')
      .leftJoinAndSelect('e.task', 't')
      .leftJoinAndSelect('t.project', 'p')
      .leftJoinAndSelect('e.user', 'u')
      .where('e.start_time >= :start', { start: weekStart.toISOString() })
      .andWhere('p.deleted_at IS NULL')
      .andWhere('p.workspace_id = :workspaceId', { workspaceId })
      .andWhere('e.start_time <= :end', { end: weekEnd.toISOString() })
      .andWhere('e.end_time IS NOT NULL')
      .orderBy('e.start_time', 'ASC');

    if (hidden.length > 0) qb.andWhere('p.id NOT IN (:...hidden)', { hidden });
    if (dto.userUuid) {
      const user = await this.userRepo.findOne({ where: { uuid: dto.userUuid } });
      if (user) qb.andWhere('e.user_id = :uid', { uid: user.id });
    }

    const entries = await qb.getMany();

    const memberMap = new Map<number, {
      userId: number;
      userUuid: string;
      firstName: string;
      lastName: string;
      email: string;
      avatarUrl: string | null;
      daily: Record<string, number>;
      total: number;
      entries: Array<{
        uuid: string;
        taskId: number;
        taskTitle: string;
        taskNumber: number;
        projectKey: string;
        description: string | null;
        date: string;
        durationMinutes: number;
        isManual: boolean;
        startTime: string;
        endTime: string | null;
      }>;
    }>();

    const dailyTotals: Record<string, number> = {};
    for (const d of days) dailyTotals[d] = 0;
    let grandTotal = 0;

    const safeIso = (val: unknown): string | null => {
      if (!val) return null;
      const dt = val instanceof Date ? val : new Date(val as string);
      return isNaN(dt.getTime()) ? null : dt.toISOString();
    };

    for (const e of entries) {
      const dur = e.durationMinutes ?? 0;
      const startDate = e.startTime instanceof Date ? e.startTime : new Date(e.startTime as any);
      if (isNaN(startDate.getTime())) continue;
      const dateKey = toLocalDate(startDate);

      if (!memberMap.has(e.userId)) {
        const daily: Record<string, number> = {};
        for (const d of days) daily[d] = 0;
        memberMap.set(e.userId, {
          userId: e.userId,
          userUuid: e.user?.uuid ?? '',
          firstName: e.user?.firstName ?? '',
          lastName: e.user?.lastName ?? '',
          email: e.user?.email ?? '',
          avatarUrl: (e.user as any)?.avatarUrl ?? null,
          daily,
          total: 0,
          entries: [],
        });
      }

      const member = memberMap.get(e.userId)!;
      if (member.daily[dateKey] !== undefined) {
        member.daily[dateKey] += dur;
      }
      member.total += dur;

      member.entries.push({
        uuid: e.uuid,
        taskId: e.taskId,
        taskTitle: e.task?.title ?? `Task #${e.taskId}`,
        taskNumber: e.task?.taskNumber ?? 0,
        projectKey: (e.task as any)?.project?.key ?? '',
        description: e.description ?? null,
        date: dateKey,
        durationMinutes: dur,
        isManual: e.isManual,
        startTime: safeIso(e.startTime) ?? '',
        endTime: safeIso(e.endTime),
      });

      if (dailyTotals[dateKey] !== undefined) {
        dailyTotals[dateKey] += dur;
      }
      grandTotal += dur;
    }

    return {
      weekStart: toLocalDate(weekStart),
      weekEnd: toLocalDate(weekEnd),
      days,
      members: Array.from(memberMap.values()).sort((a, b) => b.total - a.total),
      dailyTotals,
      grandTotal,
    };
  }
}
