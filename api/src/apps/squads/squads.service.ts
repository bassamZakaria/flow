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

@Injectable()
export class SquadsService {
  constructor(
    @InjectRepository(Squad) private readonly squadRepo: Repository<Squad>,
    @InjectRepository(SquadMember) private readonly memberRepo: Repository<SquadMember>,
    private readonly workspacesService: WorkspacesService,
    private readonly usersService: UsersService,
  ) {}

  async create(dto: CreateSquadDto): Promise<Squad> {
    const ws = await this.workspacesService.findByUuid(dto.workspaceUuid);
    const squad = this.squadRepo.create({
      name: dto.name,
      description: dto.description ?? null,
      color: dto.color ?? '#6366F1',
      workspaceId: ws.id,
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

  async findByUuid(uuid: string): Promise<Squad> {
    const squad = await this.squadRepo.findOne({ where: { uuid } });
    if (!squad) ExceptionUtility.notFound('Squad', uuid);
    return squad!;
  }

  async update(uuid: string, dto: UpdateSquadDto): Promise<Squad> {
    const squad = await this.findByUuid(uuid);
    Object.assign(squad, dto);
    return this.squadRepo.save(squad);
  }

  async remove(uuid: string): Promise<void> {
    const squad = await this.findByUuid(uuid);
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

  async addMember(squadUuid: string, dto: AddSquadMemberDto): Promise<SquadMember> {
    const squad = await this.findByUuid(squadUuid);
    const user = await this.usersService.findByUuid(dto.userUuid);
    const existing = await this.memberRepo.findOne({
      where: { squadId: squad.id, userId: user.id },
    });
    if (existing) ExceptionUtility.conflict('User is already a member of this squad');
    return this.memberRepo.save(
      this.memberRepo.create({
        squadId: squad.id,
        userId: user.id,
        role: dto.role ?? SquadRole.Member,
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
    member!.role = dto.role;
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
