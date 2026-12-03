import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ActivityLog } from '@/data-service/entities/activity/activity-log.entity';
import { ActivityAction } from '@/common/enums/domain.enums';
import { PaginationDto } from '@/common/dtos/pagination.dto';

export interface LogActivityInput {
  entityType: string;
  entityId: number;
  action: ActivityAction;
  actorId?: number | null;
  workspaceId?: number | null;
  projectId?: number | null;
  oldValue?: unknown;
  newValue?: unknown;
  metadata?: unknown;
}

@Injectable()
export class ActivityService {
  constructor(@InjectRepository(ActivityLog) private readonly logRepo: Repository<ActivityLog>) {}

  async log(input: LogActivityInput): Promise<ActivityLog> {
    // The workspace feed filters on workspace_id, so every row needs one.
    // Callers usually have a projectId in scope but not the workspaceId — derive
    // it here so task/lifecycle events actually appear in the feed instead of
    // persisting with a NULL workspace_id and vanishing.
    let workspaceId = input.workspaceId ?? null;
    if (workspaceId == null && input.projectId != null) {
      const rows = (await this.logRepo.manager.query(
        'SELECT workspace_id FROM project WHERE id = $1 LIMIT 1',
        [input.projectId],
      )) as Array<{ workspace_id: number | null }>;
      workspaceId = rows[0]?.workspace_id ?? null;
    }
    return this.logRepo.save(
      this.logRepo.create({
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        actorId: input.actorId ?? null,
        workspaceId,
        projectId: input.projectId ?? null,
        oldValue: input.oldValue !== undefined ? JSON.stringify(input.oldValue) : null,
        newValue: input.newValue !== undefined ? JSON.stringify(input.newValue) : null,
        metadata: input.metadata !== undefined ? JSON.stringify(input.metadata) : null,
      }),
    );
  }

  async list(
    dto: PaginationDto & {
      entityType?: string;
      entityId?: number;
      actorUuid?: string;
      projectUuid?: string;
      workspaceId?: number;
      hiddenProjectIds?: number[];
    },
  ): Promise<{ items: ActivityLog[]; meta: { page: number; pageSize: number; total: number } }> {
    const qb = this.logRepo.createQueryBuilder('a').leftJoinAndSelect('a.actor', 'actor');

    // Cross-tenant guard — every read must be anchored to a workspace.
    if (!dto.workspaceId) {
      return { items: [], meta: { page: dto.page, pageSize: dto.pageSize, total: 0 } };
    }
    qb.andWhere('a.workspace_id = :wid', { wid: dto.workspaceId });

    // Exclude activity anchored to a soft-deleted project; keep rows with no project.
    qb.leftJoin('project', 'p', 'p.id = a.project_id')
      .andWhere('(a.project_id IS NULL OR p.deleted_at IS NULL)');

    if (dto.hiddenProjectIds?.length) {
      qb.andWhere('(a.project_id IS NULL OR a.project_id NOT IN (:...hidden))', { hidden: dto.hiddenProjectIds });
    }
    if (dto.entityType) qb.andWhere('a.entity_type = :type', { type: dto.entityType });
    if (dto.entityId) qb.andWhere('a.entity_id = :id', { id: dto.entityId });
    if (dto.actorUuid) qb.andWhere('actor.uuid = :auuid', { auuid: dto.actorUuid });
    if (dto.projectUuid) {
      qb.andWhere(
        'a.project_id = (SELECT id FROM project WHERE uuid = :puuid AND workspace_id = :wid)',
        { puuid: dto.projectUuid, wid: dto.workspaceId },
      );
    }

    // Use camelCase property name — snake_case in orderBy crashes
    // getManyAndCount when joins are present (TypeORM 0.3 bug).
    qb.orderBy('a.createdAt', 'DESC').skip(dto.skip).take(dto.take);

    const [items, total] = await qb.getManyAndCount();
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }
}
