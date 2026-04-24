import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectList } from '@/data-service/entities/project/project-list.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { ProjectsService } from './projects.service';
import { AllowlistsService } from '../allowlists/allowlists.service';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

@Injectable()
export class ProjectListsService {
  constructor(
    @InjectRepository(ProjectList) private readonly listRepo: Repository<ProjectList>,
    private readonly projectsService: ProjectsService,
    private readonly allowlists: AllowlistsService,
    private readonly audit: AuditService,
  ) {}

  async create(projectUuid: string, data: { name: string; description?: string; color?: string }): Promise<ProjectList> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const maxPos = await this.listRepo
      .createQueryBuilder('l')
      .select('MAX(l.position)', 'max')
      .where('l.project_id = :id', { id: project.id })
      .getRawOne<{ max: number | null }>();

    const saved = await this.listRepo.save(
      this.listRepo.create({
        projectId: project.id,
        name: data.name,
        description: data.description ?? null,
        position: (maxPos?.max ?? -1) + 1,
        color: data.color ?? '#6366F1',
      }),
    );
    await this.audit.log({
      action: AuditAction.ListCreated,
      resourceType: 'List',
      resourceUuid: saved.uuid,
      metadata: { name: saved.name },
    });
    return saved;
  }

  async listForProject(
    projectUuid: string,
    caller?: { email?: string | null; role?: string | null },
  ): Promise<ProjectList[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const items = await this.listRepo.find({
      where: { projectId: project.id },
      order: { position: 'ASC' },
    });
    if (caller && caller.role !== WorkspaceRole.Owner) {
      const allowed = await this.allowlists.filterAllowedUuids(
        AllowlistResourceType.List,
        items.map((l) => l.uuid),
        caller.email ?? null,
      );
      return items.filter((l) => allowed.has(l.uuid));
    }
    return items;
  }

  async findByUuid(uuid: string): Promise<ProjectList> {
    const list = await this.listRepo.findOne({ where: { uuid } });
    if (!list) ExceptionUtility.notFound('ProjectList', uuid);
    return list!;
  }

  async update(uuid: string, data: { name?: string; description?: string; color?: string; position?: number }): Promise<ProjectList> {
    const list = await this.findByUuid(uuid);
    Object.assign(list, data);
    const saved = await this.listRepo.save(list);
    await this.audit.log({
      action: AuditAction.ListUpdated,
      resourceType: 'List',
      resourceUuid: saved.uuid,
      metadata: { patch: data },
    });
    return saved;
  }

  async remove(uuid: string): Promise<void> {
    const list = await this.findByUuid(uuid);
    await this.listRepo.remove(list);
    await this.audit.log({
      action: AuditAction.ListDeleted,
      resourceType: 'List',
      resourceUuid: list.uuid,
      metadata: { name: list.name },
    });
  }
}
