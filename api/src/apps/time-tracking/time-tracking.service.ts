import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import {
  CreateManualEntryDto,
  ListTimeEntriesDto,
  ReportSummaryDto,
  StartTimerDto,
  UpdateTimeEntryDto,
} from './dtos/time-entry.dto';

@Injectable()
export class TimeTrackingService {
  constructor(
    @InjectRepository(TimeEntry) private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskPhase) private readonly phaseRepo: Repository<TaskPhase>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  private async resolveRefs(dto: { taskUuid: string; phaseUuid?: string; userUuid: string }) {
    const task = await this.taskRepo.findOne({ where: { uuid: dto.taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', dto.taskUuid);
    const user = await this.userRepo.findOne({ where: { uuid: dto.userUuid } });
    if (!user) ExceptionUtility.notFound('User', dto.userUuid);
    let phaseId: number | null = null;
    if (dto.phaseUuid) {
      const phase = await this.phaseRepo.findOne({ where: { uuid: dto.phaseUuid } });
      if (!phase) ExceptionUtility.notFound('TaskPhase', dto.phaseUuid);
      phaseId = phase!.id;
    }
    return { task: task!, user: user!, phaseId };
  }

  async startTimer(dto: StartTimerDto): Promise<TimeEntry> {
    const refs = await this.resolveRefs(dto);
    return this.dataSource.transaction(async (manager) => {
      // Stop any other running timer for this user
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
        taskPhaseId: refs.phaseId,
        userId: refs.user.id,
        description: dto.description ?? null,
        startTime: new Date(),
        endTime: null,
        isManual: false,
      });
      return manager.save(TimeEntry, entry);
    });
  }

  async stopTimer(uuid: string): Promise<TimeEntry> {
    const entry = await this.entryRepo.findOne({ where: { uuid } });
    if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
    if (entry!.endTime) ExceptionUtility.conflict('Timer is already stopped');
    entry!.endTime = new Date();
    entry!.durationMinutes = Math.max(
      1,
      Math.round((entry!.endTime.getTime() - new Date(entry!.startTime).getTime()) / 60000),
    );
    return this.entryRepo.save(entry!);
  }

  async createManual(dto: CreateManualEntryDto): Promise<TimeEntry> {
    if (new Date(dto.endTime) <= new Date(dto.startTime)) {
      ExceptionUtility.badRequest('endTime must be after startTime');
    }
    const refs = await this.resolveRefs(dto);
    const entry = this.entryRepo.create({
      taskId: refs.task.id,
      taskPhaseId: refs.phaseId,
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

  async update(uuid: string, dto: UpdateTimeEntryDto): Promise<TimeEntry> {
    const entry = await this.entryRepo.findOne({ where: { uuid } });
    if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
    if (dto.description !== undefined) entry!.description = dto.description;
    if (dto.startTime) entry!.startTime = new Date(dto.startTime);
    if (dto.endTime) entry!.endTime = new Date(dto.endTime);
    if (entry!.endTime && entry!.startTime) {
      entry!.durationMinutes = Math.max(
        1,
        Math.round((entry!.endTime.getTime() - new Date(entry!.startTime).getTime()) / 60000),
      );
    }
    return this.entryRepo.save(entry!);
  }

  async remove(uuid: string): Promise<void> {
    const entry = await this.entryRepo.findOne({ where: { uuid } });
    if (!entry) ExceptionUtility.notFound('TimeEntry', uuid);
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

  async list(dto: ListTimeEntriesDto): Promise<{
    items: TimeEntry[];
    meta: { page: number; pageSize: number; total: number };
  }> {
    // Build where conditions. Resolve UUIDs to IDs first to avoid
    // query-builder join issues with getManyAndCount + orderBy.
    const where: Record<string, unknown> = {};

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

    const [items, total] = await this.entryRepo.findAndCount({
      where,
      relations: { task: true, user: true },
      order: { startTime: 'DESC' },
      skip: dto.skip,
      take: dto.take,
    });

    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async reportSummary(dto: ReportSummaryDto): Promise<{ totalMinutes: number; byGroup: Array<{ key: string; minutes: number }> }> {
    const qb = this.entryRepo.createQueryBuilder('e');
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
}
