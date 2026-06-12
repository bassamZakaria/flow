import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, IsNull, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import { Reminder } from '@/data-service/entities/reminder/reminder.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { UsersService } from '../users/users.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CreateReminderDto } from './dtos/reminder.dto';

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);

  constructor(
    @InjectRepository(Reminder) private readonly repo: Repository<Reminder>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    private readonly users: UsersService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(taskUuid: string, dto: CreateReminderDto, userUuid: string): Promise<Reminder> {
    const task = await this.taskRepo.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', taskUuid);
    const user = await this.users.findByUuid(userUuid);
    const triggerAt = new Date(dto.triggerAt);
    if (Number.isNaN(triggerAt.getTime())) {
      ExceptionUtility.badRequest('triggerAt is not a valid ISO date');
    }
    return this.repo.save(
      this.repo.create({
        taskId: task!.id,
        taskUuid: task!.uuid,
        userId: user.id,
        triggerAt,
        note: dto.note ?? null,
      }),
    );
  }

  async listForTask(taskUuid: string, userUuid: string): Promise<Reminder[]> {
    const task = await this.taskRepo.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', taskUuid);
    const user = await this.users.findByUuid(userUuid);
    return this.repo.find({
      where: { taskId: task!.id, userId: user.id } as FindOptionsWhere<Reminder>,
      order: { triggerAt: 'ASC' },
    });
  }

  async listForUser(userUuid: string, opts: { upcomingOnly?: boolean } = {}): Promise<Reminder[]> {
    const user = await this.users.findByUuid(userUuid);
    const where: Record<string, unknown> = { userId: user.id };
    if (opts.upcomingOnly) {
      where.firedAt = IsNull();
      where.triggerAt = MoreThan(new Date());
    }
    return this.repo.find({
      where: where as FindOptionsWhere<Reminder>,
      order: { triggerAt: 'ASC' },
    });
  }

  async remove(uuid: string, userUuid: string): Promise<void> {
    const user = await this.users.findByUuid(userUuid);
    const row = await this.repo.findOne({ where: { uuid, userId: user.id } });
    if (!row) ExceptionUtility.notFound('Reminder', uuid);
    await this.repo.remove(row!);
  }

  /**
   * Fires due reminders whose `firedAt` is still null, at most 500 per pass.
   * Each row is claimed with an atomic conditional UPDATE before notifying, so
   * concurrent replicas never double-fire: whoever flips `firedAt` first wins
   * and the loser skips the row. If the notification dispatch fails, the claim
   * is released so the next tick retries.
   *
   * Intended to be called by the scheduler; returns the claimed+notified count.
   */
  async firePending(now: Date = new Date()): Promise<number> {
    const due = await this.repo.find({
      where: {
        triggerAt: LessThanOrEqual(now) as unknown as Date,
        firedAt: IsNull() as unknown as Date | null,
      } as FindOptionsWhere<Reminder>,
      relations: { task: true },
      order: { triggerAt: 'ASC' },
      take: 500,
    });
    if (due.length === 0) return 0;

    let fired = 0;
    for (const r of due) {
      // Atomic claim — loses the race cleanly when another replica got here first.
      const claimed = (await this.repo.manager.query(
        `UPDATE reminder SET fired_at = $1 WHERE id = $2 AND fired_at IS NULL RETURNING id`,
        [now, r.id],
      )) as Array<{ id: number }>;
      if (claimed.length === 0) continue;
      try {
        await this.notifications.notifyMany([r.userId], 'TASK_REMINDER', {
          entityType: 'task',
          entityId: r.taskId,
          entityUuid: r.taskUuid,
          projectId: r.task?.projectId ?? null,
          payload: { note: r.note, taskTitle: r.task?.title ?? null, reminderUuid: r.uuid },
        });
        fired += 1;
      } catch (err) {
        this.logger.error(`failed to fire reminder ${r.uuid}`, err as Error);
        // Un-claim so the next tick retries the notification.
        try {
          await this.repo.manager.query(`UPDATE reminder SET fired_at = NULL WHERE id = $1`, [r.id]);
        } catch (unclaimErr) {
          this.logger.error(
            `failed to un-claim reminder ${r.uuid} — row stays claimed without a notification`,
            unclaimErr as Error,
          );
        }
      }
    }
    return fired;
  }
}
