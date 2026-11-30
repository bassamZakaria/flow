import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, IsNull, Repository } from 'typeorm';
import { Notification, NotificationType } from '@/data-service/entities/notification/notification.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { UsersService } from '../users/users.service';
import { ListNotificationsDto } from './dtos/list-notifications.dto';

export interface NotifyContext {
  actorId?: number | null;
  entityType?: string;
  entityId?: number | null;
  entityUuid?: string | null;
  projectId?: number | null;
  projectUuid?: string | null;
  payload?: Record<string, unknown> | null;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification) private readonly repo: Repository<Notification>,
    private readonly usersService: UsersService,
    private readonly allowlists: AllowlistsService,
  ) {}

  // Security: a notification carries project content (titles, comment excerpts), so only
  // workspace members the project's allowlists let through may receive it.
  private async recipientsWhoCanSee(recipientIds: number[], projectId: number): Promise<number[]> {
    if (recipientIds.length === 0) return [];
    const rows = (await this.repo.manager.query(
      `SELECT u.id, u.email, wm.role, p.uuid AS project_uuid, s.uuid AS space_uuid
         FROM "user" u
         JOIN project p ON p.id = $1
         LEFT JOIN space s ON s.id = p.space_id
         JOIN workspace_member wm ON wm.user_id = u.id AND wm.workspace_id = p.workspace_id
        WHERE u.id = ANY($2)`,
      [projectId, recipientIds],
    )) as Array<{ id: number; email: string; role: WorkspaceRole; project_uuid: string; space_uuid: string | null }>;
    const allowed: number[] = [];
    for (const r of rows) {
      const bypass = r.role === WorkspaceRole.Owner || r.role === WorkspaceRole.Admin;
      if (
        bypass ||
        ((await this.allowlists.isAllowed(AllowlistResourceType.Project, r.project_uuid, r.email)) &&
          (!r.space_uuid || (await this.allowlists.isAllowed(AllowlistResourceType.Space, r.space_uuid, r.email))))
      ) {
        allowed.push(r.id);
      }
    }
    return allowed;
  }

  /**
   * Creates one notification row per recipient. Silently dedupes recipients
   * by Set semantics. Skips recipients matching `ctx.actorId` — no self-notify.
   */
  async notifyMany(
    recipientIds: number[],
    type: NotificationType,
    ctx: NotifyContext,
  ): Promise<void> {
    let unique = Array.from(new Set(recipientIds)).filter(
      (id) => id && id !== ctx.actorId,
    );
    if (ctx.projectId) unique = await this.recipientsWhoCanSee(unique, ctx.projectId);
    if (unique.length === 0) return;

    const rows = unique.map((rid) =>
      this.repo.create({
        recipientId: rid,
        actorId: ctx.actorId ?? null,
        type,
        entityType: ctx.entityType ?? 'task',
        entityId: ctx.entityId ?? null,
        entityUuid: ctx.entityUuid ?? null,
        projectId: ctx.projectId ?? null,
        projectUuid: ctx.projectUuid ?? null,
        payload: ctx.payload ? JSON.stringify(ctx.payload) : null,
      }),
    );
    await this.repo.save(rows);
  }

  async listForUser(userUuid: string, dto: ListNotificationsDto) {
    const user = await this.usersService.findByUuid(userUuid);
    const where: FindOptionsWhere<Notification> = { recipientId: user.id };
    if (dto.type) where.type = dto.type;
    if (dto.unread === 'true') where.readAt = IsNull();

    const [items, total] = await this.repo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      relations: { actor: true },
      take: dto.take,
      skip: dto.skip,
    });
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async unreadCount(userUuid: string): Promise<number> {
    const user = await this.usersService.findByUuid(userUuid);
    return this.repo.count({ where: { recipientId: user.id, readAt: IsNull() } });
  }

  async markRead(uuid: string, userUuid: string): Promise<Notification> {
    const user = await this.usersService.findByUuid(userUuid);
    const row = await this.repo.findOne({ where: { uuid, recipientId: user.id } });
    if (!row) ExceptionUtility.notFound('Notification', uuid);
    if (!row!.readAt) {
      row!.readAt = new Date();
      await this.repo.save(row!);
    }
    return row!;
  }

  async markAllRead(userUuid: string): Promise<number> {
    const user = await this.usersService.findByUuid(userUuid);
    const result = await this.repo.update(
      { recipientId: user.id, readAt: IsNull() } as FindOptionsWhere<Notification>,
      { readAt: new Date() },
    );
    return result.affected ?? 0;
  }

  /** Helper for tests — counts total rows for a user irrespective of read state. */
  async countForUser(userUuid: string, filters?: { type?: NotificationType }): Promise<number> {
    const user = await this.usersService.findByUuid(userUuid);
    const where: FindOptionsWhere<Notification> = { recipientId: user.id };
    if (filters?.type) where.type = filters.type;
    return this.repo.count({ where });
  }

}
