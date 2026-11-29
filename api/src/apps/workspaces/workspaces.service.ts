import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Space } from '@/data-service/entities/space.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ActivityAction, WorkspaceRole } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { CreateWorkspaceDto } from './dtos/create-workspace.dto';
import { UpdateWorkspaceDto } from './dtos/update-workspace.dto';
import { AddMemberDto, UpdateMemberRoleDto } from './dtos/add-member.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { UsersService } from '../users/users.service';
import { ActivityService } from '../activity/activity.service';
import { PermissionsService } from '@/apps/permissions/permissions.service';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { seedDefaultWorkflow } from '@/apps/workflows/default-workflow.seed';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { InvitationStatus } from '@/apps/invitations/invitation-status.enum';

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

@Injectable()
export class WorkspacesService {
  constructor(
    @InjectRepository(Workspace) private readonly workspaceRepo: Repository<Workspace>,
    @InjectRepository(WorkspaceMember) private readonly memberRepo: Repository<WorkspaceMember>,
    @InjectRepository(Space) private readonly spaceRepo: Repository<Space>,
    @InjectRepository(WorkspaceInvitation)
    private readonly invitationRepo: Repository<WorkspaceInvitation>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly activityService: ActivityService,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateWorkspaceDto): Promise<Workspace> {
    const owner = await this.usersService.findByUuid(dto.ownerUuid);
    const base = slugify(dto.name) || 'workspace';

    // PR6: rely on the DB unique constraint, retry-on-conflict up to a few attempts.
    // The old check-then-insert was racy under contention — two concurrent creates
    // could both see slug=free and both insert.
    const maxAttempts = 5;
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const slug = dto.slug
        ? dto.slug
        : attempt === 0
          ? base
          : `${base}-${attempt + 1}`;
      try {
        const created = await this.dataSource.transaction(async (manager) => {
          const ws = await manager.save(
            Workspace,
            manager.create(Workspace, {
              name: dto.name,
              description: dto.description ?? null,
              slug,
              color: dto.color ?? '#6366F1',
              icon: dto.icon ?? null,
              ownerId: owner.id,
            }),
          );

          await manager.save(
            WorkspaceMember,
            manager.create(WorkspaceMember, {
              workspaceId: ws.id,
              userId: owner.id,
              role: WorkspaceRole.Owner,
            }),
          );

          await manager.save(
            Space,
            manager.create(Space, {
              workspaceId: ws.id,
              name: 'General',
              color: '#6366F1',
              position: 0,
            }),
          );

          return ws;
        });
        await this.permissions.seedDefaults(created.id);
        await this.dataSource.transaction((manager) =>
          seedDefaultWorkflow(manager, created.id, owner.id),
        );
        return created;
      } catch (err) {
        lastErr = err;
        const msg = (err as Error)?.message ?? '';
        const isUnique = /unique|UNIQUE|duplicate/i.test(msg);
        if (!isUnique || dto.slug) throw err; // explicit slug: do not retry
        // else: try the next suffix
      }
    }
    throw lastErr ?? new Error('Failed to reserve a unique workspace slug');
  }

  async findAll(
    dto: PaginationDto,
    memberUserId?: number | null,
  ): Promise<{ items: Workspace[]; meta: { page: number; pageSize: number; total: number } }> {
    // PR1: when a caller identity is available, restrict to workspaces they
    // have a membership row in. When memberUserId is undefined (dev/auth-off)
    // the whole table is returned, preserving the legacy workflow.
    const qb = this.workspaceRepo.createQueryBuilder('w').orderBy('w.createdAt', 'DESC');
    if (memberUserId !== undefined && memberUserId !== null) {
      qb.innerJoin(
        'workspace_member',
        'wm',
        'wm.workspace_id = w.id AND wm.user_id = :uid',
        { uid: memberUserId },
      );
    }
    qb.skip(dto.skip).take(dto.take);
    const [items, total] = await qb.getManyAndCount();
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async findByUuid(uuid: string): Promise<Workspace> {
    const ws = await this.workspaceRepo.findOne({ where: { uuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', uuid);
    return ws!;
  }

  async update(uuid: string, dto: UpdateWorkspaceDto): Promise<Workspace> {
    const ws = await this.findByUuid(uuid);
    const before = {
      name: ws.name,
      description: ws.description ?? null,
      slug: ws.slug,
      color: ws.color,
      icon: ws.icon ?? null,
    };
    Object.assign(ws, dto);
    const saved = await this.workspaceRepo.save(ws);
    const after = {
      name: saved.name,
      description: saved.description ?? null,
      slug: saved.slug,
      color: saved.color,
      icon: saved.icon ?? null,
    };
    const changed: Record<string, { old: unknown; new: unknown }> = {};
    for (const k of Object.keys(before) as Array<keyof typeof before>) {
      if (before[k] !== after[k]) changed[k] = { old: before[k], new: after[k] };
    }
    if (Object.keys(changed).length > 0) {
      await this.activityService.log({
        entityType: 'workspace',
        entityId: saved.id,
        action: ActivityAction.Updated,
        workspaceId: saved.id,
        oldValue: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.old])),
        newValue: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.new])),
        metadata: { fields: Object.keys(changed) },
      });
      await this.audit.log({
        action: AuditAction.WorkspaceSettingsUpdated,
        workspaceUuid: saved.uuid,
        resourceType: 'Workspace',
        resourceUuid: saved.uuid,
        metadata: { changed },
      });
    }
    return saved;
  }

  async remove(uuid: string): Promise<void> {
    const ws = await this.findByUuid(uuid);
    await this.workspaceRepo.softRemove(ws);
    await this.activityService.log({
      entityType: 'workspace',
      entityId: ws.id,
      action: ActivityAction.Deleted,
      workspaceId: ws.id,
      oldValue: { name: ws.name, slug: ws.slug },
    });
  }

  // ---------- Members ----------
  async listMembers(workspaceUuid: string): Promise<Array<WorkspaceMember & { user: User }>> {
    const ws = await this.findByUuid(workspaceUuid);
    return (await this.memberRepo.find({
      where: { workspaceId: ws.id },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    })) as Array<WorkspaceMember & { user: User }>;
  }

  async addMember(workspaceUuid: string, dto: AddMemberDto): Promise<WorkspaceMember> {
    const ws = await this.findByUuid(workspaceUuid);
    const user = await this.usersService.findByUuid(dto.userUuid);
    if (user.isAgent) ExceptionUtility.forbidden('Agents belong to the workspace that created them');
    const existing = await this.memberRepo.findOne({
      where: { workspaceId: ws.id, userId: user.id },
    });
    if (existing) ExceptionUtility.conflict('User is already a member of this workspace');
    // Ownership is granted only at workspace creation. Adding a member as OWNER
    // would let an admin mint co-owners and escalate above themselves.
    if (dto.role === WorkspaceRole.Owner) {
      ExceptionUtility.forbidden('Cannot add a member as OWNER');
    }
    const saved = await this.memberRepo.save(
      this.memberRepo.create({ workspaceId: ws.id, userId: user.id, role: dto.role }),
    );
    await this.audit.log({
      action: AuditAction.MemberAdded,
      workspaceUuid: ws.uuid,
      resourceType: 'Member',
      resourceUuid: user.uuid,
      metadata: { role: dto.role },
    });
    return saved;
  }

  async updateMemberRole(
    workspaceUuid: string,
    userUuid: string,
    dto: UpdateMemberRoleDto,
  ): Promise<WorkspaceMember> {
    const ws = await this.findByUuid(workspaceUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const member = await this.memberRepo.findOne({
      where: { workspaceId: ws.id, userId: user.id },
    });
    if (!member) ExceptionUtility.notFound('Member', userUuid);
    // Never promote to OWNER, and never demote the sitting owner — otherwise an
    // admin could seize ownership or lock the owner out. Ownership transfer is a
    // deliberate, separate owner-only operation (not this endpoint).
    if (dto.role === WorkspaceRole.Owner) {
      ExceptionUtility.forbidden('Cannot promote a member to OWNER');
    }
    if (member!.role === WorkspaceRole.Owner) {
      ExceptionUtility.forbidden("The workspace owner's role cannot be changed");
    }
    const oldRole = member!.role;
    member!.role = dto.role;
    const saved = await this.memberRepo.save(member!);
    await this.audit.log({
      action: AuditAction.MemberRoleChanged,
      workspaceUuid: ws.uuid,
      resourceType: 'Member',
      resourceUuid: user.uuid,
      metadata: { oldRole, newRole: dto.role },
    });
    return saved;
  }

  async removeMember(workspaceUuid: string, userUuid: string): Promise<void> {
    const ws = await this.findByUuid(workspaceUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const member = await this.memberRepo.findOne({
      where: { workspaceId: ws.id, userId: user.id },
    });
    if (!member) ExceptionUtility.notFound('Member', userUuid);
    if (member!.role === WorkspaceRole.Owner) {
      ExceptionUtility.forbidden('Cannot remove the workspace owner');
    }
    await this.memberRepo.remove(member!);
    await this.invitationRepo.update(
      { workspaceId: ws.id, email: user.email.toLowerCase(), status: InvitationStatus.Pending },
      { status: InvitationStatus.Revoked },
    );
    await this.audit.log({
      action: AuditAction.MemberRemoved,
      workspaceUuid: ws.uuid,
      resourceType: 'Member',
      resourceUuid: user.uuid,
    });
  }

  // ---------- GitHub linking ----------

  /**
   * Set or clear the GitHub login for a member of `workspaceUuid`. Admin-gated
   * at the controller. Stored case-insensitively (lowercased) on the User.
   */
  async setMemberGithubLogin(
    workspaceUuid: string,
    userUuid: string,
    rawLogin: string | null,
  ): Promise<User> {
    const ws = await this.findByUuid(workspaceUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const member = await this.memberRepo.findOne({
      where: { workspaceId: ws.id, userId: user.id },
    });
    if (!member) ExceptionUtility.notFound('Member', userUuid);
    const oldLogin = user.githubLogin ?? null;
    await this.usersService.applyGithubLogin(user, rawLogin);
    const saved = await this.dataSource.manager.save(User, user);
    if (oldLogin !== (saved.githubLogin ?? null)) {
      await this.audit.log({
        action: AuditAction.MemberGithubLinkChanged,
        workspaceUuid: ws.uuid,
        resourceType: 'Member',
        resourceUuid: user.uuid,
        metadata: {
          oldValue: oldLogin,
          newValue: saved.githubLogin ?? null,
        },
      });
    }
    return saved;
  }

}
