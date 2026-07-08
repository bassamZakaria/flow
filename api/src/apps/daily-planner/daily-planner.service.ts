import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { DailyPlan } from '@/data-service/entities/daily-planner/daily-plan.entity';
import {
  DailyPlanItem,
  DailyPlanItemStatus,
} from '@/data-service/entities/daily-planner/daily-plan-item.entity';
import { DailyPlanRevision } from '@/data-service/entities/daily-planner/daily-plan-revision.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import {
  AddPlanItemDto,
  ReorderPlanDto,
  UpdatePlanItemDto,
} from './dtos/daily-plan.dto';

const ROLLUP_ALGO_VERSION = 1;

export interface TodayPayload {
  uuid: string | null;
  planDate: string;
  userTz: string;
  committedAt: string | null;
  totalPlannedMinutes: number;
  // Total planned minutes snapshotted at commit. NULL before commit.
  committedTotalPlannedMinutes: number | null;
  // current totalPlannedMinutes - committedTotalPlannedMinutes.
  // NULL before commit so the UI can hide the chip.
  plannedDeltaMinutes: number | null;
  workdayMinutes: number;
  items: Array<{
    uuid: string;
    taskUuid: string | null;
    taskTitle: string;
    taskNumber: number | null;
    projectKey: string | null;
    position: number;
    plannedMinutes: number;
    estimatedMinutes: number;
    status: DailyPlanItemStatus;
    isPrivate: boolean;
    actualMinutes: number;
    isRunning: boolean;
  }>;
}

@Injectable()
export class DailyPlannerService {
  private readonly logger = new Logger(DailyPlannerService.name);

  constructor(
    @InjectRepository(DailyPlan) private readonly planRepo: Repository<DailyPlan>,
    @InjectRepository(DailyPlanItem) private readonly itemRepo: Repository<DailyPlanItem>,
    @InjectRepository(DailyPlanRevision) private readonly revRepo: Repository<DailyPlanRevision>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TimeEntry) private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Workspace) private readonly workspaceRepo: Repository<Workspace>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  // ---------------------------------------------------------------------------
  // Read
  // ---------------------------------------------------------------------------

  async getToday(userUuid: string, workspaceUuid: string, dateOverride?: string): Promise<TodayPayload> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);
    await this.assertMembership(user!.id, workspace!.id);

    const planDate = dateOverride ?? this.todayInUserTz(user!.timezone);

    let plan = await this.planRepo.findOne({
      where: { userId: user!.id, planDate, workspaceId: workspace!.id },
    });
    if (!plan) {
      plan = await this.planRepo.save(
        this.planRepo.create({
          userId: user!.id,
          workspaceId: workspace!.id,
          planDate,
          userTz: user!.timezone,
          totalPlannedMinutes: 0,
        }),
      );
    }

    const items = (
      await this.itemRepo.find({
        where: { planId: plan.id },
        relations: { task: { project: true } },
        order: { position: 'ASC' },
      })
    ).filter((i) => !i.task?.project?.deletedAt);

    // Single query for actual minutes per task today (in user TZ)
    const dayBounds = this.dayBoundsInUserTz(planDate, user!.timezone);
    const actuals = items.length
      ? await this.entryRepo
          .createQueryBuilder('e')
          .select('e.task_id', 'taskId')
          .addSelect('COALESCE(SUM(e.duration_minutes), 0)', 'minutes')
          .addSelect('BOOL_OR(e.end_time IS NULL)', 'running')
          .where('e.user_id = :uid', { uid: user!.id })
          .andWhere('e.start_time >= :from', { from: dayBounds.from })
          .andWhere('e.start_time < :to', { to: dayBounds.to })
          .andWhere('e.task_id IN (:...ids)', {
            ids: items.map((i) => i.taskId).filter((t): t is number => !!t),
          })
          .groupBy('e.task_id')
          .getRawMany<{ taskId: number; minutes: string; running: boolean }>()
      : [];
    const actualByTask = new Map<number, { minutes: number; running: boolean }>();
    for (const a of actuals) {
      actualByTask.set(a.taskId, { minutes: Number(a.minutes), running: a.running });
    }

    const committedTotal = plan.committedTotalPlannedMinutes ?? null;
    return {
      uuid: plan.uuid,
      planDate: plan.planDate,
      userTz: plan.userTz,
      committedAt: plan.committedAt ? plan.committedAt.toISOString() : null,
      totalPlannedMinutes: plan.totalPlannedMinutes,
      committedTotalPlannedMinutes: committedTotal,
      plannedDeltaMinutes:
        committedTotal == null ? null : plan.totalPlannedMinutes - committedTotal,
      workdayMinutes: workspace!.defaultWorkdayMinutes,
      items: items.map((i) => {
        const estimated = i.task?.estimatedTotalMinutes ?? 0;
        const actual = i.taskId != null ? actualByTask.get(i.taskId) : undefined;
        return {
          uuid: i.uuid,
          taskUuid: i.task?.uuid ?? null,
          taskTitle: i.task?.title ?? 'Removed task',
          taskNumber: i.task?.taskNumber ?? null,
          projectKey: (i.task as Task & { project?: { key: string } } | undefined)?.project?.key ?? null,
          position: i.position,
          plannedMinutes: i.plannedMinutes ?? estimated,
          estimatedMinutes: estimated,
          status: i.status,
          isPrivate: i.isPrivate,
          actualMinutes: actual?.minutes ?? 0,
          isRunning: actual?.running ?? false,
        };
      }),
    };
  }

  async getPrLinksForToday(
    userUuid: string,
    workspaceUuid: string,
  ): Promise<{ linksByTaskUuid: Record<string, string[]> }> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);
    await this.assertMembership(user!.id, workspace!.id);

    const planDate = this.todayInUserTz(user!.timezone);
    const plan = await this.planRepo.findOne({
      where: { userId: user!.id, planDate, workspaceId: workspace!.id },
    });
    if (!plan) return { linksByTaskUuid: {} };

    const items = await this.itemRepo.find({ where: { planId: plan.id } });
    const taskIds = items.map((i) => i.taskId).filter((t): t is number => !!t);
    if (taskIds.length === 0) return { linksByTaskUuid: {} };

    const rows = await this.dataSource
      .createQueryBuilder()
      .select('t.uuid', 'taskUuid')
      .addSelect('p.url', 'url')
      .from('task_pull_request', 'p')
      .innerJoin('task', 't', 't.id = p.task_id')
      .where('p.task_id IN (:...ids)', { ids: taskIds })
      .getRawMany<{ taskUuid: string; url: string }>();

    const linksByTaskUuid: Record<string, string[]> = {};
    for (const row of rows) {
      if (!linksByTaskUuid[row.taskUuid]) linksByTaskUuid[row.taskUuid] = [];
      linksByTaskUuid[row.taskUuid].push(row.url);
    }
    return { linksByTaskUuid };
  }

  // ---------------------------------------------------------------------------
  // Mutations — each appends a daily_plan_revision row when the plan is committed.
  // ---------------------------------------------------------------------------

  async addItem(
    userUuid: string,
    workspaceUuid: string,
    dto: AddPlanItemDto,
  ): Promise<TodayPayload> {
    const { plan, manager } = await this.beginPlanMutation(userUuid, workspaceUuid);
    const task = await manager.findOne(Task, {
      where: { uuid: dto.taskUuid },
      relations: { project: true },
    });
    if (!task) ExceptionUtility.notFound('Task', dto.taskUuid);
    if (task!.project?.workspaceId !== plan.workspaceId) {
      ExceptionUtility.forbidden('Task does not belong to this workspace');
    }

    const existing = await manager.findOne(DailyPlanItem, {
      where: { planId: plan.id, taskId: task!.id },
    });
    if (existing) ExceptionUtility.conflict('Task already on today');

    const maxPosition = await manager
      .createQueryBuilder(DailyPlanItem, 'i')
      .select('COALESCE(MAX(i.position), -1)', 'max')
      .where('i.plan_id = :pid', { pid: plan.id })
      .getRawOne<{ max: number }>();

    const item = manager.create(DailyPlanItem, {
      planId: plan.id,
      taskId: task!.id,
      position: (maxPosition?.max ?? -1) + 1,
      plannedMinutes: dto.plannedMinutes ?? null,
      isPrivate: dto.isPrivate ?? false,
      status: 'planned' as DailyPlanItemStatus,
    });
    await manager.save(DailyPlanItem, item);

    await this.recomputeTotal(manager, plan.id);
    if (plan.committedAt) {
      await this.appendRevision(manager, plan.id, 'add', { taskUuid: dto.taskUuid });
    }

    return this.getToday(userUuid, workspaceUuid, plan.planDate);
  }

  async updateItem(
    userUuid: string,
    workspaceUuid: string,
    itemUuid: string,
    dto: UpdatePlanItemDto,
  ): Promise<TodayPayload> {
    const { plan, manager } = await this.beginPlanMutation(userUuid, workspaceUuid);
    const item = await manager.findOne(DailyPlanItem, { where: { uuid: itemUuid, planId: plan.id } });
    if (!item) ExceptionUtility.notFound('DailyPlanItem', itemUuid);

    const revisions: Array<{ kind: 'minutes' | 'private' | 'status'; payload: Record<string, unknown> }> = [];
    if (dto.plannedMinutes !== undefined) {
      revisions.push({ kind: 'minutes', payload: { from: item!.plannedMinutes, to: dto.plannedMinutes } });
      item!.plannedMinutes = dto.plannedMinutes;
    }
    if (dto.isPrivate !== undefined) {
      revisions.push({ kind: 'private', payload: { from: item!.isPrivate, to: dto.isPrivate } });
      item!.isPrivate = dto.isPrivate;
    }
    if (dto.status !== undefined) {
      revisions.push({ kind: 'status', payload: { from: item!.status, to: dto.status } });
      item!.status = dto.status;
      if (dto.status === 'done' && !item!.completedAt) item!.completedAt = new Date();
      if (dto.status !== 'done') item!.completedAt = null;
    }

    await manager.save(DailyPlanItem, item!);
    await this.recomputeTotal(manager, plan.id);
    if (plan.committedAt) {
      for (const r of revisions) {
        await this.appendRevision(manager, plan.id, r.kind, r.payload);
      }
    }

    return this.getToday(userUuid, workspaceUuid, plan.planDate);
  }

  async removeItem(userUuid: string, workspaceUuid: string, itemUuid: string): Promise<TodayPayload> {
    const { plan, manager } = await this.beginPlanMutation(userUuid, workspaceUuid);
    const item = await manager.findOne(DailyPlanItem, { where: { uuid: itemUuid, planId: plan.id } });
    if (!item) ExceptionUtility.notFound('DailyPlanItem', itemUuid);

    const taskUuid = item!.task?.uuid ?? null;
    await manager.remove(DailyPlanItem, item!);
    await this.recomputeTotal(manager, plan.id);
    if (plan.committedAt) {
      await this.appendRevision(manager, plan.id, 'remove', { itemUuid, taskUuid });
    }

    return this.getToday(userUuid, workspaceUuid, plan.planDate);
  }

  async reorder(
    userUuid: string,
    workspaceUuid: string,
    dto: ReorderPlanDto,
  ): Promise<TodayPayload> {
    const { plan, manager } = await this.beginPlanMutation(userUuid, workspaceUuid);
    const items = await manager.find(DailyPlanItem, { where: { planId: plan.id } });
    const byUuid = new Map(items.map((i) => [i.uuid, i]));

    if (dto.itemUuids.length !== items.length || !dto.itemUuids.every((u) => byUuid.has(u))) {
      ExceptionUtility.badRequest('Reorder list must include every item exactly once');
    }

    for (let pos = 0; pos < dto.itemUuids.length; pos++) {
      const item = byUuid.get(dto.itemUuids[pos])!;
      if (item.position !== pos) {
        item.position = pos;
        await manager.save(DailyPlanItem, item);
      }
    }

    if (plan.committedAt) {
      await this.appendRevision(manager, plan.id, 'reorder', { order: dto.itemUuids });
    }
    return this.getToday(userUuid, workspaceUuid, plan.planDate);
  }

  // Commit ("Start the day") — wrap in a single transaction so an api restart
  // mid-commit cannot leave an orphan plan with committed_at set and zero items.
  async commit(userUuid: string, workspaceUuid: string): Promise<TodayPayload> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);

    const planDate = this.todayInUserTz(user!.timezone);

    return this.dataSource.transaction(async (manager) => {
      let plan = await manager.findOne(DailyPlan, {
        where: { userId: user!.id, planDate, workspaceId: workspace!.id },
      });
      if (!plan) {
        plan = await manager.save(
          manager.create(DailyPlan, {
            userId: user!.id,
            workspaceId: workspace!.id,
            planDate,
            userTz: user!.timezone,
          }),
        );
      }
      if (!plan.committedAt) {
        plan.committedAt = new Date();
        // Snapshot the planned minutes at commit time. The value is append-only —
        // never overwritten — so the fit strip can show "delta from commit"
        // without consulting the revision log.
        plan.committedTotalPlannedMinutes = plan.totalPlannedMinutes;
        await manager.save(DailyPlan, plan);
      }
      // No revision row on the commit itself — the snapshot is the commit.
      return this.getToday(userUuid, workspaceUuid, plan.planDate);
    });
  }

  // ---------------------------------------------------------------------------
  // Scheduler-callable methods. Both are idempotent on (user, plan_date).
  // ---------------------------------------------------------------------------

  async seedToday(): Promise<{ created: number; skipped: number }> {
    // Advisory-lock guard. Multiple api replicas all run @Cron locally, so
    // without this lock every metric doubles. Use a single deterministic key
    // per logical job (plan_date is computed per-user, so we lock on the job
    // name + a UTC bucket date).
    const lockKey = this.advisoryKey('seed', new Date().toISOString().slice(0, 10));
    const acquired = await this.tryAdvisoryLock(lockKey);
    if (!acquired) {
      this.logger.log(`seedToday skipped — advisory lock held by another replica`);
      return { created: 0, skipped: 0 };
    }
    try {
      const users = await this.userRepo.find({ where: { isActive: true } });
      const ownedWorkspaces = users.length
        ? await this.workspaceRepo.find({ where: { ownerId: In(users.map((u) => u.id)) } })
        : [];
      const workspaceByOwner = new Map<number, Workspace>();
      for (const ws of ownedWorkspaces) {
        if (!workspaceByOwner.has(ws.ownerId)) workspaceByOwner.set(ws.ownerId, ws);
      }
      let created = 0;
      let skipped = 0;
      for (const u of users) {
        const today = this.todayInUserTz(u.timezone);
        // Pick an arbitrary workspace for the user — multi-workspace seeding is future
        // work; v1 picks the user's owned workspace if any, else skip.
        const ws = workspaceByOwner.get(u.id);
        if (!ws) {
          skipped++;
          continue;
        }
        const result = await this.dataSource.query(
          `INSERT INTO "daily_plan" ("uuid", "user_id", "workspace_id", "plan_date", "user_tz")
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT ("user_id", "plan_date") DO NOTHING
           RETURNING "id"`,
          [randomUUID(), u.id, ws.id, today, u.timezone],
        );
        if (result.length > 0) created++;
        else skipped++;
      }
      this.logger.log(`daily_plan.snapshot users=${users.length} created=${created} skipped=${skipped}`);
      return { created, skipped };
    } finally {
      await this.releaseAdvisoryLock(lockKey);
    }
  }

  async rollupActuals(): Promise<{ updated: number }> {
    const lockKey = this.advisoryKey('rollup', new Date().toISOString().slice(0, 10));
    const acquired = await this.tryAdvisoryLock(lockKey);
    if (!acquired) {
      this.logger.log('rollupActuals skipped — advisory lock held');
      return { updated: 0 };
    }
    try {
      // For every plan whose plan_date == today_in_user_tz, recompute actuals
      // per-item from time_entry, set plan.actual_minutes, and compute
      // eta_accuracy_pct. Per-user transaction so partial failure leaves a
      // known-clean tail; the next run picks up where we stopped.
      // plan_date == today_in_user_tz can only fall within ±1 day of UTC today,
      // so bound the fetch instead of loading the whole table.
      const utcToday = new Date().toISOString().slice(0, 10);
      const candidatePlans = await this.planRepo
        .createQueryBuilder('p')
        .where('p.rollup_algo_version = :v', { v: ROLLUP_ALGO_VERSION })
        .andWhere(`p.plan_date BETWEEN (:today::date - 1) AND (:today::date + 1)`, { today: utcToday })
        .getMany();
      let updated = 0;

      for (const plan of candidatePlans) {
        if (plan.planDate !== this.todayInUserTz(plan.userTz)) continue;
        try {
          await this.dataSource.transaction(async (manager) => {
            const items = await manager.find(DailyPlanItem, { where: { planId: plan.id } });
            const dayBounds = this.dayBoundsInUserTz(plan.planDate, plan.userTz);
            let totalActual = 0;
            for (const item of items) {
              if (item.taskId == null) continue;
              const result = await manager
                .createQueryBuilder(TimeEntry, 'e')
                .select('COALESCE(SUM(e.duration_minutes), 0)', 'm')
                .where('e.user_id = :uid', { uid: plan.userId })
                .andWhere('e.task_id = :tid', { tid: item.taskId })
                .andWhere('e.start_time >= :from', { from: dayBounds.from })
                .andWhere('e.start_time < :to', { to: dayBounds.to })
                .andWhere('e.end_time IS NOT NULL')
                .getRawOne<{ m: string }>();
              const minutes = Number(result?.m ?? 0);
              item.actualMinutes = minutes;
              totalActual += minutes;
              await manager.save(DailyPlanItem, item);
            }
            plan.actualMinutes = totalActual;
            plan.etaAccuracyPct = this.computeEtaAccuracy(plan.totalPlannedMinutes, totalActual);
            await manager.save(DailyPlan, plan);
            updated++;
          });
        } catch (err) {
          this.logger.error(
            `rollup failed for plan=${plan.uuid} user=${plan.userId} date=${plan.planDate}: ${(err as Error).message}`,
          );
        }
      }

      this.logger.log(`daily_plan.rollup updated=${updated}`);
      return { updated };
    } finally {
      await this.releaseAdvisoryLock(lockKey);
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  // Defense-in-depth: the WorkspaceScopeGuard already enforces membership for
  // these routes via the workspaceUuid query param, but a future route change
  // could silently drop that. Keep the same assertion in the service layer.
  private async assertMembership(userId: number, workspaceId: number): Promise<void> {
    const rows = await this.dataSource.query(
      `SELECT 1 FROM workspace_member WHERE user_id = $1 AND workspace_id = $2 LIMIT 1`,
      [userId, workspaceId],
    );
    if (rows.length === 0) ExceptionUtility.forbidden('Not a member of this workspace');
  }

  private async beginPlanMutation(
    userUuid: string,
    workspaceUuid: string,
  ): Promise<{ plan: DailyPlan; manager: EntityManager }> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);
    await this.assertMembership(user!.id, workspace!.id);

    const planDate = this.todayInUserTz(user!.timezone);
    let plan = await this.planRepo.findOne({
      where: { userId: user!.id, planDate, workspaceId: workspace!.id },
    });
    if (!plan) {
      plan = await this.planRepo.save(
        this.planRepo.create({
          userId: user!.id,
          workspaceId: workspace!.id,
          planDate,
          userTz: user!.timezone,
        }),
      );
    }
    return { plan, manager: this.planRepo.manager };
  }

  private async recomputeTotal(manager: EntityManager, planId: number): Promise<void> {
    const result = await manager
      .createQueryBuilder(DailyPlanItem, 'i')
      .leftJoin('task', 't', 't.id = i.task_id')
      .select('COALESCE(SUM(COALESCE(i.planned_minutes, t.estimated_total_minutes, 0)), 0)', 'total')
      .where('i.plan_id = :pid', { pid: planId })
      .andWhere(`i.status IN ('planned', 'done')`)
      .getRawOne<{ total: string }>();
    await manager.update(DailyPlan, { id: planId }, { totalPlannedMinutes: Number(result?.total ?? 0) });
  }

  private async appendRevision(
    manager: EntityManager,
    planId: number,
    kind: DailyPlanRevision['changeKind'],
    payload: Record<string, unknown>,
  ): Promise<void> {
    await manager.save(
      manager.create(DailyPlanRevision, { planId, changeKind: kind, payload }),
    );
  }

  private todayInUserTz(tz: string): string {
    // YYYY-MM-DD in the given IANA timezone, never server UTC.
    try {
      const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      });
      return fmt.format(new Date());
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  private dayBoundsInUserTz(planDate: string, tz: string): { from: string; to: string } {
    // Construct the two ISO timestamps that bracket the day in the user's TZ.
    // For a generic IANA TZ, we approximate by using the local-midnight-as-UTC
    // pair shifted by the offset at planDate. Postgres stores TIMESTAMP without
    // TZ in UTC for our case; the shift below is good enough for the rollup.
    const start = new Date(`${planDate}T00:00:00`);
    const end = new Date(`${planDate}T00:00:00`);
    end.setDate(end.getDate() + 1);
    // Apply the offset for the timezone at start-of-day.
    const offset = this.tzOffsetMinutes(tz, start);
    const from = new Date(start.getTime() - offset * 60 * 1000).toISOString();
    const to = new Date(end.getTime() - offset * 60 * 1000).toISOString();
    return { from, to };
  }

  private tzOffsetMinutes(tz: string, when: Date): number {
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const parts = fmt.formatToParts(when);
      const lookup = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
      const asUtc = Date.UTC(
        lookup('year'),
        lookup('month') - 1,
        lookup('day'),
        lookup('hour'),
        lookup('minute'),
        lookup('second'),
      );
      return Math.round((asUtc - when.getTime()) / 60000);
    } catch {
      return 0;
    }
  }

  private computeEtaAccuracy(planned: number, actual: number): string | null {
    if (!planned) return null;
    const diff = Math.abs(planned - actual);
    const pct = 1 - Math.min(1, diff / planned);
    return pct.toFixed(3);
  }

  private advisoryKey(job: string, date: string): bigint {
    // pg_advisory_lock takes a bigint. Hash the (job, date) pair into one.
    let h = 14695981039346656037n;
    const fnvPrime = 1099511628211n;
    const mask = (1n << 63n) - 1n;
    for (const ch of `${job}:${date}`) {
      h = ((h ^ BigInt(ch.charCodeAt(0))) * fnvPrime) & mask;
    }
    return h;
  }

  private async tryAdvisoryLock(key: bigint): Promise<boolean> {
    const rows = await this.dataSource.query(
      `SELECT pg_try_advisory_lock($1::bigint) AS got`,
      [key.toString()],
    );
    return rows[0]?.got === true || rows[0]?.got === 't';
  }

  private async releaseAdvisoryLock(key: bigint): Promise<void> {
    await this.dataSource.query(`SELECT pg_advisory_unlock($1::bigint)`, [key.toString()]);
  }
}
