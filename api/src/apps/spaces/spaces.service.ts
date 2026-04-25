import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Space } from '@/data-service/entities/space.entity';
import { Folder } from '@/data-service/entities/folder.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AllowlistsService } from '../allowlists/allowlists.service';
import { CreateSpaceDto, UpdateSpaceDto } from './dtos/space.dto';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

@Injectable()
export class SpacesService {
  constructor(
    @InjectRepository(Space) private readonly spaceRepo: Repository<Space>,
    @InjectRepository(Folder) private readonly folderRepo: Repository<Folder>,
    @InjectRepository(Project) private readonly projectRepo: Repository<Project>,
    private readonly workspacesService: WorkspacesService,
    private readonly allowlists: AllowlistsService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateSpaceDto): Promise<Space> {
    const workspace = await this.workspacesService.findByUuid(dto.workspaceUuid as string);

    const maxPos = await this.spaceRepo
      .createQueryBuilder('s')
      .select('MAX(s.position)', 'max')
      .where('s.workspace_id = :id', { id: workspace.id })
      .getRawOne<{ max: number | null }>();

    const saved = await this.spaceRepo.save(
      this.spaceRepo.create({
        workspaceId: workspace.id,
        name: dto.name,
        description: dto.description ?? null,
        color: dto.color ?? '#6366F1',
        icon: dto.icon ?? null,
        position: (maxPos?.max ?? -1) + 1,
      }),
    );
    await this.audit.log({
      action: AuditAction.SpaceCreated,
      resourceType: 'Space',
      resourceUuid: saved.uuid,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async listForWorkspace(
    workspaceUuid: string,
    dto: PaginationDto,
    caller?: { email?: string | null; role?: string | null },
  ): Promise<{ items: Space[]; meta: { page: number; pageSize: number; total: number } }> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const [items, total] = await this.spaceRepo.findAndCount({
      where: { workspaceId: workspace.id },
      order: { position: 'ASC' },
      skip: dto.skip,
      take: dto.take,
    });
    if (caller && caller.role !== WorkspaceRole.Owner && caller.role !== WorkspaceRole.Admin) {
      const allowed = await this.allowlists.filterAllowedUuids(
        AllowlistResourceType.Space,
        items.map((s) => s.uuid),
        caller.email ?? null,
      );
      const filtered = items.filter((s) => allowed.has(s.uuid));
      return {
        items: filtered,
        meta: { page: dto.page, pageSize: dto.pageSize, total: filtered.length },
      };
    }
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  async findByUuid(uuid: string): Promise<Space> {
    const space = await this.spaceRepo.findOne({ where: { uuid } });
    if (!space) ExceptionUtility.notFound('Space', uuid);
    return space!;
  }

  async update(uuid: string, dto: UpdateSpaceDto): Promise<Space> {
    const space = await this.findByUuid(uuid);
    Object.assign(space, dto);
    const saved = await this.spaceRepo.save(space);
    await this.audit.log({
      action: AuditAction.SpaceUpdated,
      resourceType: 'Space',
      resourceUuid: saved.uuid,
      metadata: { patch: dto },
    });
    return saved;
  }

  async remove(uuid: string): Promise<void> {
    const space = await this.findByUuid(uuid);
    const [projectCount, folderCount] = await Promise.all([
      this.projectRepo.count({ where: { spaceId: space.id } }),
      this.folderRepo.count({ where: { spaceId: space.id } }),
    ]);
    if (projectCount > 0 || folderCount > 0) {
      ExceptionUtility.conflict('Space has projects or folders — move or delete them first');
    }
    await this.spaceRepo.softRemove(space);
    await this.audit.log({
      action: AuditAction.SpaceDeleted,
      resourceType: 'Space',
      resourceUuid: space.uuid,
      metadata: { name: space.name },
    });
  }
}
