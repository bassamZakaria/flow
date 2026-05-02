import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import {
  GoogleSyncStatus,
  VacationRequest,
  VacationStatus,
  VacationType,
} from '@/data-service/entities/hr/vacation-request.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { GoogleCalendarService } from '../integrations/google-calendar.service';
import {
  CalendarRangeDto,
  CreateVacationRequestDto,
  DecideVacationDto,
  ListVacationRequestsDto,
  UpdateVacationRequestDto,
} from './dtos/vacation.dto';

@Injectable()
export class HrService {
  private readonly logger = new Logger(HrService.name);

  constructor(
    @InjectRepository(VacationRequest) private readonly vacationRepo: Repository<VacationRequest>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly googleCalendar: GoogleCalendarService,
  ) {}

  async create(dto: CreateVacationRequestDto): Promise<VacationRequest> {
    const requester = await this.userRepo.findOne({ where: { uuid: dto.requesterUuid } });
    if (!requester) ExceptionUtility.notFound('User', dto.requesterUuid);

    const start = toDateOnly(dto.startDate);
    const end = toDateOnly(dto.endDate);
    if (end < start) ExceptionUtility.badRequest('endDate must be on or after startDate');

    const overlap = await this.vacationRepo
      .createQueryBuilder('v')
      .where('v.requester_id = :uid', { uid: requester!.id })
      .andWhere('v.status IN (:...statuses)', {
        statuses: [VacationStatus.Pending, VacationStatus.Approved],
      })
      .andWhere('v.start_date <= :end AND v.end_date >= :start', { start, end })
      .getOne();
    if (overlap) {
      ExceptionUtility.conflict('You already have a request covering these dates');
    }

    const entity = this.vacationRepo.create({
      requesterId: requester!.id,
      type: dto.type,
      startDate: start,
      endDate: end,
      reason: dto.reason ?? null,
      status: VacationStatus.Pending,
      googleSyncStatus: GoogleSyncStatus.None,
    });
    return this.vacationRepo.save(entity);
  }

  async update(uuid: string, dto: UpdateVacationRequestDto): Promise<VacationRequest> {
    const rec = await this.findByUuid(uuid);
    if (rec.status !== VacationStatus.Pending) {
      ExceptionUtility.conflict('Only pending requests can be edited');
    }
    if (dto.type !== undefined) rec.type = dto.type;
    if (dto.startDate !== undefined) rec.startDate = toDateOnly(dto.startDate);
    if (dto.endDate !== undefined) rec.endDate = toDateOnly(dto.endDate);
    if (dto.reason !== undefined) rec.reason = dto.reason;
    if (rec.endDate < rec.startDate) ExceptionUtility.badRequest('endDate must be on or after startDate');
    return this.vacationRepo.save(rec);
  }

  async cancel(uuid: string): Promise<VacationRequest> {
    const rec = await this.findByUuid(uuid);
    if (rec.status === VacationStatus.Cancelled || rec.status === VacationStatus.Rejected) {
      ExceptionUtility.conflict(`Cannot cancel a ${rec.status.toLowerCase()} request`);
    }
    const wasApproved = rec.status === VacationStatus.Approved;
    rec.status = VacationStatus.Cancelled;
    const saved = await this.vacationRepo.save(rec);
    if (wasApproved && saved.googleEventId) {
      await this.deleteGoogleEvent(saved);
    }
    return saved;
  }

  async approve(uuid: string, dto: DecideVacationDto): Promise<VacationRequest> {
    const rec = await this.findByUuid(uuid);
    if (rec.status !== VacationStatus.Pending) {
      ExceptionUtility.conflict('Only pending requests can be approved');
    }
    const decider = await this.userRepo.findOne({ where: { uuid: dto.deciderUuid } });
    if (!decider) ExceptionUtility.notFound('User', dto.deciderUuid);
    rec.status = VacationStatus.Approved;
    rec.decidedById = decider!.id;
    rec.decidedAt = new Date();
    rec.decisionNote = dto.note ?? null;
    const saved = await this.vacationRepo.save(rec);
    await this.createGoogleEvent(saved);
    return this.findByUuid(saved.uuid);
  }

  async reject(uuid: string, dto: DecideVacationDto): Promise<VacationRequest> {
    const rec = await this.findByUuid(uuid);
    if (rec.status === VacationStatus.Rejected || rec.status === VacationStatus.Cancelled) {
      ExceptionUtility.conflict(`Cannot reject a ${rec.status.toLowerCase()} request`);
    }
    const wasApproved = rec.status === VacationStatus.Approved;
    const decider = await this.userRepo.findOne({ where: { uuid: dto.deciderUuid } });
    if (!decider) ExceptionUtility.notFound('User', dto.deciderUuid);
    rec.status = VacationStatus.Rejected;
    rec.decidedById = decider!.id;
    rec.decidedAt = new Date();
    rec.decisionNote = dto.note ?? null;
    const saved = await this.vacationRepo.save(rec);
    if (wasApproved && saved.googleEventId) {
      await this.deleteGoogleEvent(saved);
    }
    return saved;
  }

  async findByUuid(uuid: string): Promise<VacationRequest> {
    const rec = await this.vacationRepo.findOne({
      where: { uuid },
      relations: { requester: true, decidedBy: true },
    });
    if (!rec) ExceptionUtility.notFound('VacationRequest', uuid);
    return rec!;
  }

  async assertOwnedBy(uuid: string, userUuid: string): Promise<void> {
    const rec = await this.findByUuid(uuid);
    if (rec.requester?.uuid !== userUuid) {
      ExceptionUtility.forbidden('You may only modify your own vacation request');
    }
  }

  async list(dto: ListVacationRequestsDto): Promise<{
    items: VacationRequest[];
    meta: { page: number; pageSize: number; total: number };
  }> {
    const where: Record<string, unknown> = {};
    if (dto.requesterUuid) {
      const user = await this.userRepo.findOne({ where: { uuid: dto.requesterUuid } });
      if (!user) return { items: [], meta: { page: dto.page, pageSize: dto.pageSize, total: 0 } };
      where.requesterId = user.id;
    }
    if (dto.status) where.status = dto.status;
    if (dto.type) where.type = dto.type;
    if (dto.from && dto.to) {
      where.startDate = Between(toDateOnly(dto.from), toDateOnly(dto.to));
    } else if (dto.from) {
      where.startDate = MoreThanOrEqual(toDateOnly(dto.from));
    } else if (dto.to) {
      where.startDate = LessThanOrEqual(toDateOnly(dto.to));
    }

    const [items, total] = await this.vacationRepo.findAndCount({
      where,
      relations: { requester: true, decidedBy: true },
      order: { startDate: 'DESC' },
      skip: dto.skip,
      take: dto.take,
    });
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async calendar(dto: CalendarRangeDto): Promise<VacationRequest[]> {
    const from = toDateOnly(dto.from);
    const to = toDateOnly(dto.to);
    const qb = this.vacationRepo
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.requester', 'u')
      .where('v.status = :status', { status: VacationStatus.Approved })
      .andWhere('v.start_date <= :to AND v.end_date >= :from', { from, to })
      .orderBy('v.start_date', 'ASC');
    if (dto.type) qb.andWhere('v.type = :type', { type: dto.type });
    return qb.getMany();
  }

  async outToday(): Promise<VacationRequest[]> {
    const today = toDateOnly(new Date());
    return this.vacationRepo
      .createQueryBuilder('v')
      .leftJoinAndSelect('v.requester', 'u')
      .where('v.status = :status', { status: VacationStatus.Approved })
      .andWhere('v.start_date <= :today AND v.end_date >= :today', { today })
      .getMany();
  }

  async upcomingForUser(userUuid: string): Promise<VacationRequest[]> {
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) return [];
    const today = toDateOnly(new Date());
    return this.vacationRepo.find({
      where: [
        { requesterId: user.id, status: VacationStatus.Approved, endDate: MoreThanOrEqual(today) },
        { requesterId: user.id, status: VacationStatus.Pending, endDate: MoreThanOrEqual(today) },
      ],
      order: { startDate: 'ASC' },
      take: 10,
    });
  }

  // --- Google Calendar sync -------------------------------------------------

  private async createGoogleEvent(rec: VacationRequest): Promise<void> {
    const requester = await this.userRepo.findOne({ where: { id: rec.requesterId } });
    if (!requester) return;
    try {
      const integration = await this.googleCalendar.getIntegration(rec.requesterId);
      if (!integration) {
        rec.googleSyncStatus = GoogleSyncStatus.Pending;
        rec.googleSyncError = 'User has not connected Google Calendar';
        await this.vacationRepo.save(rec);
        this.logger.warn(`Skipping Google sync for vacation ${rec.uuid}: no integration`);
        return;
      }
      const summary = `${requester.firstName} - Out of Office (${labelForType(rec.type)})`;
      const eventId = await this.googleCalendar.createAllDayEvent({
        userId: rec.requesterId,
        summary,
        description: rec.reason ?? undefined,
        startDate: rec.startDate,
        endDate: rec.endDate,
      });
      rec.googleEventId = eventId ?? null;
      rec.googleSyncStatus = eventId ? GoogleSyncStatus.Synced : GoogleSyncStatus.Pending;
      rec.googleSyncError = null;
      await this.vacationRepo.save(rec);
    } catch (err) {
      rec.googleSyncStatus = GoogleSyncStatus.Failed;
      rec.googleSyncError = (err as Error).message.slice(0, 500);
      await this.vacationRepo.save(rec);
      this.logger.error(`Google sync failed for vacation ${rec.uuid}: ${rec.googleSyncError}`);
    }
  }

  private async deleteGoogleEvent(rec: VacationRequest): Promise<void> {
    if (!rec.googleEventId) return;
    try {
      await this.googleCalendar.deleteEvent(rec.requesterId, rec.googleEventId);
      rec.googleEventId = null;
      rec.googleSyncStatus = GoogleSyncStatus.None;
      rec.googleSyncError = null;
      await this.vacationRepo.save(rec);
    } catch (err) {
      rec.googleSyncStatus = GoogleSyncStatus.Failed;
      rec.googleSyncError = (err as Error).message.slice(0, 500);
      await this.vacationRepo.save(rec);
      this.logger.error(`Google delete failed for vacation ${rec.uuid}: ${rec.googleSyncError}`);
    }
  }
}

function toDateOnly(value: Date | string): string {
  if (typeof value === 'string') return value.slice(0, 10);
  const y = value.getFullYear();
  const m = String(value.getMonth() + 1).padStart(2, '0');
  const d = String(value.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function labelForType(type: VacationType): string {
  switch (type) {
    case VacationType.Vacation:
      return 'Vacation';
    case VacationType.Sick:
      return 'Sick';
    case VacationType.Personal:
      return 'Personal';
    case VacationType.Unpaid:
      return 'Unpaid';
  }
}
