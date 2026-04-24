import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, LessThanOrEqual, MoreThanOrEqual, Repository, FindOptionsWhere } from 'typeorm';
import { AuditLog } from '@/data-service/entities/audit/audit-log.entity';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { getAuditContext } from './audit-context';

export interface LogArgs {
  workspaceUuid?: string | null;
  actorUserUuid?: string | null;
  action: AuditAction;
  resourceType?: string | null;
  resourceUuid?: string | null;
  metadata?: Record<string, unknown> | null;
}

export interface QueryArgs {
  workspaceUuid: string;
  actorUserUuid?: string;
  action?: AuditAction;
  resourceType?: string;
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectRepository(AuditLog) private readonly repo: Repository<AuditLog>) {}

  async log(args: LogArgs): Promise<void> {
    try {
      const ctx = getAuditContext();
      await this.repo.save(
        this.repo.create({
          workspaceUuid: args.workspaceUuid ?? ctx.workspaceUuid ?? null,
          actorUserUuid: args.actorUserUuid ?? ctx.actorUserUuid ?? null,
          action: args.action,
          resourceType: args.resourceType ?? null,
          resourceUuid: args.resourceUuid ?? null,
          metadata: args.metadata ? JSON.stringify(args.metadata) : null,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
        }),
      );
    } catch (err) {
      // Audit writes must never break user-facing requests.
      this.logger.warn(`Failed to write audit log: ${(err as Error).message}`);
    }
  }

  async query(
    args: QueryArgs,
  ): Promise<{ items: AuditLog[]; total: number; page: number; pageSize: number }> {
    const page = args.page ?? 1;
    const pageSize = Math.min(args.pageSize ?? 25, 100);
    const where: FindOptionsWhere<AuditLog> = { workspaceUuid: args.workspaceUuid };
    if (args.actorUserUuid) where.actorUserUuid = args.actorUserUuid;
    if (args.action) where.action = args.action;
    if (args.resourceType) where.resourceType = args.resourceType;
    if (args.from && args.to) where.createdAt = Between(args.from, args.to);
    else if (args.from) where.createdAt = MoreThanOrEqual(args.from);
    else if (args.to) where.createdAt = LessThanOrEqual(args.to);

    const [items, total] = await this.repo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return { items, total, page, pageSize };
  }
}
