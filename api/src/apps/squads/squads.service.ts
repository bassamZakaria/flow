import { WorkspaceMemberGuard } from '@/apps/users/workspace-member.guard';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Squad } from '@/data-service/entities/squad/squad.entity';
import { SquadMember } from '@/data-service/entities/squad/squad-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { SquadRole } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { UsersService } from '../users/users.service';
import { CreateSquadDto } from './dtos/create-squad.dto';
import { UpdateSquadDto } from './dtos/update-squad.dto';
import { AddSquadMemberDto, UpdateSquadMemberRoleDto } from './dtos/squad-member.dto';

export type SquadTreeNode = Squad & { memberCount: number };

export interface UserSquadLink {
  squad: Squad;
  role: SquadRole;
  capacityPercent: number;
}

@Injectable()
export class SquadsService {
  constructor(
    @InjectRepository(Squad) private readonly squadRepo: Repository<Squad>,
    @InjectRepository(SquadMember) private readonly memberRepo: Repository<SquadMember>,
    private readonly workspacesService: WorkspacesService,
    private readonly usersService: UsersService,
    private readonly workspaceMembers: WorkspaceMemberGuard,
  ) {}

  async create(dto: CreateSquadDto): Promise<Squad> {
    const ws = await this.workspacesService.findByUuid(dto.workspaceUuid);
    let parentId: number | null = null;
    if (dto.parentUuid) {
      const parent = await this.findByUuid(dto.parentUuid);
      if (parent.workspaceId !== ws.id) {
        ExceptionUtility.badRequest('Parent squad must belong to the same workspace');
      }
      parentId = parent.id;
    }
    const squad = this.squadRepo.create({
      name: dto.name,
      description: dto.description ?? null,
      color: dto.color ?? '#6366F1',
      workspaceId: ws.id,
      parentId,
    });
    return this.squadRepo.save(squad);
  }

  async findAllForWorkspace(
    workspaceUuid: string,
  ): Promise<{ items: Squad[]; meta: { total: number } }> {
    const ws = await this.workspacesService.findByUuid(workspaceUuid);
    const [items, total] = await this.squadRepo.findAndCount({
      where: { workspaceId: ws.id },
      order: { createdAt: 'ASC' },
    });
    return { items, meta: { total } };
  }

  async findTreeForWorkspace(
    workspaceUuid: string,
  ): Promise<{ items: SquadTreeNode[]; meta: { total: number } }> {
    const ws = await this.workspacesService.findByUuid(workspaceUuid);
    const squads = await this.squadRepo.find({
      where: { workspaceId: ws.id },
      order: { createdAt: 'ASC' },
    });
    if (squads.length === 0) return { items: [], meta: { total: 0 } };
    const counts = await this.memberRepo
      .createQueryBuilder('m')
      .select('m.squad_id', 'squadId')
      .addSelect('COUNT(*)', 'cnt')
      .where('m.squad_id IN (:...ids)', { ids: squads.map((s) => s.id) })
      .groupBy('m.squad_id')
      .getRawMany<{ squadId: number; cnt: string }>();
    const countMap = new Map<number, number>(
      counts.map((c) => [Number(c.squadId), Number(c.cnt)]),
    );
    const items = squads.map(
      (s) => Object.assign(s, { memberCount: countMap.get(s.id) ?? 0 }) as SquadTreeNode,
    );
    return { items, meta: { total: items.length } };
  }

  async findByUuid(uuid: string): Promise<Squad> {
    const squad = await this.squadRepo.findOne({ where: { uuid } });
    if (!squad) ExceptionUtility.notFound('Squad', uuid);
    return squad!;
  }

  async update(uuid: string, dto: UpdateSquadDto): Promise<Squad> {
    const squad = await this.findByUuid(uuid);
    if (dto.parentUuid !== undefined) {
      if (dto.parentUuid === null) {
        squad.parentId = null;
      } else {
        if (dto.parentUuid === uuid) {
          ExceptionUtility.badRequest("A squad can't be its own parent");
        }
        const parent = await this.findByUuid(dto.parentUuid);
        if (parent.workspaceId !== squad.workspaceId) {
          ExceptionUtility.badRequest('Parent squad must belong to the same workspace');
        }
        await this.assertNoCycle(squad.id, parent.id);
        squad.parentId = parent.id;
      }
    }
    if (dto.name !== undefined) squad.name = dto.name;
    if (dto.description !== undefined) squad.description = dto.description ?? null;
    if (dto.color !== undefined) squad.color = dto.color;
    return this.squadRepo.save(squad);
  }

  private async assertNoCycle(squadId: number, candidateParentId: number): Promise<void> {
    let current: number | null | undefined = candidateParentId;
    const visited = new Set<number>();
    while (current) {
      if (current === squadId) {
        ExceptionUtility.badRequest("Can't move a squad into its own descendant");
      }
      if (visited.has(current)) break;
      visited.add(current);
      const row = await this.squadRepo.findOne({ where: { id: current } });
      current = row?.parentId ?? null;
    }
  }

  async remove(uuid: string): Promise<void> {
    const squad = await this.findByUuid(uuid);
    await this.squadRepo.update({ parentId: squad.id }, { parentId: null });
    await this.squadRepo.softRemove(squad);
  }

  // ---------- Members ----------

  async listMembers(squadUuid: string): Promise<Array<SquadMember & { user: User }>> {
    const squad = await this.findByUuid(squadUuid);
    return (await this.memberRepo.find({
      where: { squadId: squad.id },
      relations: { user: true },
      order: { createdAt: 'ASC' },
    })) as Array<SquadMember & { user: User }>;
  }

  async listSquadsForUser(
    userUuid: string,
    workspaceId: number | undefined,
  ): Promise<{ items: UserSquadLink[]; totalCapacityPercent: number }> {
    if (!workspaceId) ExceptionUtility.forbidden('This request is not tied to a workspace');
    const user = await this.usersService.findByUuid(userUuid);
    const rows = await this.memberRepo.find({
      where: { userId: user.id, squad: { workspaceId } },
      relations: { squad: true },
      order: { createdAt: 'ASC' },
    });
    const items = rows.map((m) => ({
      squad: m.squad,
      role: m.role,
      capacityPercent: m.capacityPercent,
    }));
    const totalCapacityPercent = items.reduce((s, r) => s + (r.capacityPercent ?? 0), 0);
    return { items, totalCapacityPercent };
  }

  async addMember(squadUuid: string, dto: AddSquadMemberDto): Promise<SquadMember> {
    const squad = await this.findByUuid(squadUuid);
    const user = await this.usersService.findByUuid(dto.userUuid);
    await this.workspaceMembers.assertAllMembers([dto.userUuid], squad.workspaceId);
    const existing = await this.memberRepo.findOne({
      where: { squadId: squad.id, userId: user.id },
    });
    if (existing) ExceptionUtility.conflict('User is already a member of this squad');
    return this.memberRepo.save(
      this.memberRepo.create({
        squadId: squad.id,
        userId: user.id,
        role: dto.role ?? SquadRole.Member,
        capacityPercent: dto.capacityPercent ?? 100,
      }),
    );
  }

  async updateMemberRole(
    squadUuid: string,
    userUuid: string,
    dto: UpdateSquadMemberRoleDto,
  ): Promise<SquadMember> {
    const squad = await this.findByUuid(squadUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const member = await this.memberRepo.findOne({
      where: { squadId: squad.id, userId: user.id },
    });
    if (!member) ExceptionUtility.notFound('Squad member', userUuid);
    if (dto.role !== undefined) member!.role = dto.role;
    if (dto.capacityPercent !== undefined) member!.capacityPercent = dto.capacityPercent;
    return this.memberRepo.save(member!);
  }

  async removeMember(squadUuid: string, userUuid: string): Promise<void> {
    const squad = await this.findByUuid(squadUuid);
    const user = await this.usersService.findByUuid(userUuid);
    const member = await this.memberRepo.findOne({
      where: { squadId: squad.id, userId: user.id },
    });
    if (!member) ExceptionUtility.notFound('Squad member', userUuid);
    await this.memberRepo.remove(member!);
  }
}
