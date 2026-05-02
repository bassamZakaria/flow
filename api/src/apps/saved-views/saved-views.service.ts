import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, IsNull, Not, Repository } from 'typeorm';
import { SavedView } from '@/data-service/entities/saved-view.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { CreateSavedViewDto, ReorderSavedViewsDto, UpdateSavedViewDto } from './dtos/saved-view.dto';
import { EMPTY_CONFIG, ViewConfigDto } from './dtos/view-config.dto';

@Injectable()
export class SavedViewsService {
  constructor(
    @InjectRepository(SavedView) private readonly viewRepo: Repository<SavedView>,
    private readonly projectsService: ProjectsService,
    private readonly usersService: UsersService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async create(projectUuid: string, dto: CreateSavedViewDto, ownerUuid?: string): Promise<SavedView> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const ownerId = ownerUuid ? (await this.usersService.findByUuid(ownerUuid)).id : null;
    const visibility = dto.visibility ?? 'shared';
    if (visibility === 'private' && !ownerId) {
      ExceptionUtility.badRequest('Private views require an authenticated owner');
    }

    if (dto.isDefault) {
      await this.unsetDefaultFor(project.id, visibility, visibility === 'private' ? ownerId : null);
    }

    const maxPos = await this.viewRepo.maximum('position', { projectId: project.id });

    return this.viewRepo.save(
      this.viewRepo.create({
        scope: 'project',
        projectId: project.id,
        ownerId: visibility === 'private' ? ownerId : null,
        name: dto.name,
        viewType: dto.viewType,
        config: JSON.stringify(dto.config ?? EMPTY_CONFIG),
        visibility,
        description: dto.description ?? null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        isPinned: dto.isPinned ?? true,
        isDefault: dto.isDefault ?? false,
        position: (maxPos ?? -1) + 1,
      }),
    );
  }

  async createForWorkspace(workspaceUuid: string, dto: CreateSavedViewDto, ownerUuid?: string): Promise<SavedView> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const ownerId = ownerUuid ? (await this.usersService.findByUuid(ownerUuid)).id : null;
    const visibility = dto.visibility ?? 'shared';
    if (visibility === 'private' && !ownerId) {
      ExceptionUtility.badRequest('Private views require an authenticated owner');
    }
    // Workspace-scope v1 only supports list view — cross-project board/gantt/calendar
    // would need more renderer work.
    if (dto.viewType !== 'list') {
      ExceptionUtility.badRequest('Workspace-level views only support the List view type');
    }
    if (dto.isDefault) {
      await this.unsetDefaultForWorkspace(workspace.id, visibility, visibility === 'private' ? ownerId : null);
    }
    const maxPos = await this.viewRepo.maximum('position', { workspaceId: workspace.id });
    return this.viewRepo.save(
      this.viewRepo.create({
        scope: 'workspace',
        projectId: null,
        workspaceId: workspace.id,
        ownerId: visibility === 'private' ? ownerId : null,
        name: dto.name,
        viewType: dto.viewType,
        config: JSON.stringify(dto.config ?? EMPTY_CONFIG),
        visibility,
        description: dto.description ?? null,
        icon: dto.icon ?? null,
        color: dto.color ?? null,
        isPinned: dto.isPinned ?? true,
        isDefault: dto.isDefault ?? false,
        position: (maxPos ?? -1) + 1,
      }),
    );
  }

  async listVisibleForWorkspace(workspaceUuid: string, callerUuid?: string): Promise<SavedView[]> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const callerId = callerUuid ? (await this.usersService.findByUuid(callerUuid)).id : null;
    return this.viewRepo.find({
      where: [
        { workspaceId: workspace.id, scope: 'workspace', visibility: 'shared' } as FindOptionsWhere<SavedView>,
        ...(callerId
          ? [{ workspaceId: workspace.id, scope: 'workspace', visibility: 'private', ownerId: callerId } as FindOptionsWhere<SavedView>]
          : []),
      ],
      order: { isPinned: 'DESC', position: 'ASC', name: 'ASC' },
    });
  }

  async listVisibleForProject(projectUuid: string, callerUuid?: string): Promise<SavedView[]> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const callerId = callerUuid ? (await this.usersService.findByUuid(callerUuid)).id : null;

    return this.viewRepo.find({
      where: [
        { projectId: project.id, visibility: 'shared' } as FindOptionsWhere<SavedView>,
        ...(callerId
          ? [{ projectId: project.id, visibility: 'private', ownerId: callerId } as FindOptionsWhere<SavedView>]
          : []),
      ],
      order: { isPinned: 'DESC', position: 'ASC', name: 'ASC' },
    });
  }

  async findByUuid(uuid: string): Promise<SavedView> {
    const view = await this.viewRepo.findOne({ where: { uuid } as FindOptionsWhere<SavedView> });
    if (!view) ExceptionUtility.notFound('SavedView', uuid);
    return view!;
  }

  async assertCanModify(uuid: string, callerUuid?: string, callerWorkspaceRole?: string): Promise<SavedView> {
    const view = await this.findByUuid(uuid);
    if (view.visibility === 'shared') {
      if (callerWorkspaceRole === 'OWNER' || callerWorkspaceRole === 'ADMIN') return view;
    }
    if (callerUuid && view.ownerId != null) {
      const caller = await this.usersService.findByUuid(callerUuid);
      if (caller.id === view.ownerId) return view;
    }
    ExceptionUtility.forbidden('You may only modify your own saved views');
  }

  async update(uuid: string, dto: UpdateSavedViewDto, callerUuid?: string, callerRole?: string): Promise<SavedView> {
    const view = await this.assertCanModify(uuid, callerUuid, callerRole);

    if (dto.viewType && dto.viewType !== view.viewType) {
      const current: ViewConfigDto = JSON.parse(view.config);
      const preserved: ViewConfigDto = {
        filters: current.filters,
        sort: current.sort,
        groupBy: current.groupBy,
      };
      view.config = JSON.stringify(preserved);
      view.viewType = dto.viewType;
    }

    if (dto.isDefault) {
      if (view.scope === 'workspace' && view.workspaceId != null) {
        await this.unsetDefaultForWorkspace(view.workspaceId, view.visibility, view.ownerId ?? null, view.id);
      } else if (view.projectId != null) {
        await this.unsetDefaultFor(view.projectId, view.visibility, view.ownerId ?? null, view.id);
      }
    }

    if (dto.name !== undefined) view.name = dto.name;
    if (dto.description !== undefined) view.description = dto.description ?? null;
    if (dto.icon !== undefined) view.icon = dto.icon ?? null;
    if (dto.color !== undefined) view.color = dto.color ?? null;
    if (dto.visibility !== undefined) view.visibility = dto.visibility;
    if (dto.isPinned !== undefined) view.isPinned = dto.isPinned;
    if (dto.isDefault !== undefined) view.isDefault = dto.isDefault;
    if (dto.config !== undefined) view.config = JSON.stringify(dto.config);

    return this.viewRepo.save(view);
  }

  async duplicate(uuid: string, ownerUuid?: string): Promise<SavedView> {
    const source = await this.findByUuid(uuid);
    const ownerId = ownerUuid ? (await this.usersService.findByUuid(ownerUuid)).id : null;
    const scopeFilter = source.scope === 'workspace'
      ? { workspaceId: source.workspaceId ?? undefined }
      : { projectId: source.projectId ?? undefined };
    const maxPos = await this.viewRepo.maximum('position', scopeFilter as FindOptionsWhere<SavedView>);

    return this.viewRepo.save(
      this.viewRepo.create({
        scope: source.scope,
        projectId: source.projectId,
        workspaceId: source.workspaceId,
        ownerId,
        name: `${source.name} (copy)`,
        viewType: source.viewType,
        config: source.config,
        visibility: 'private',
        description: source.description,
        icon: source.icon,
        color: source.color,
        isPinned: true,
        isDefault: false,
        position: (maxPos ?? -1) + 1,
      }),
    );
  }

  async remove(uuid: string, callerUuid?: string, callerRole?: string): Promise<void> {
    const view = await this.assertCanModify(uuid, callerUuid, callerRole);
    const { projectId, visibility, ownerId, isDefault } = view;
    await this.viewRepo.remove(view);

    if (isDefault) {
      const where: FindOptionsWhere<SavedView> = {
        projectId,
        visibility,
        isPinned: true,
      } as FindOptionsWhere<SavedView>;
      if (ownerId == null) {
        (where as Record<string, unknown>).ownerId = IsNull();
      } else {
        (where as Record<string, unknown>).ownerId = ownerId;
      }
      const candidate = await this.viewRepo.findOne({
        where,
        order: { position: 'ASC' },
      });
      if (candidate) {
        candidate.isDefault = true;
        await this.viewRepo.save(candidate);
      }
    }
  }

  async reorder(projectUuid: string, dto: ReorderSavedViewsDto): Promise<void> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const rows = await this.viewRepo.find({
      where: { projectId: project.id, uuid: In(dto.orderedUuids) } as FindOptionsWhere<SavedView>,
    });
    const byUuid = new Map(rows.map((r) => [r.uuid, r]));
    for (let i = 0; i < dto.orderedUuids.length; i++) {
      const row = byUuid.get(dto.orderedUuids[i]);
      if (row) {
        row.position = i;
        await this.viewRepo.save(row);
      }
    }
  }

  private async unsetDefaultFor(
    projectId: number | null | undefined,
    visibility: 'private' | 'shared',
    ownerId: number | null,
    excludeId?: number,
  ): Promise<void> {
    if (projectId == null) return;
    const where: FindOptionsWhere<SavedView> = {
      projectId,
      visibility,
      isDefault: true,
    } as FindOptionsWhere<SavedView>;
    if (ownerId == null) {
      (where as Record<string, unknown>).ownerId = IsNull();
    } else {
      (where as Record<string, unknown>).ownerId = ownerId;
    }
    if (excludeId) {
      (where as Record<string, unknown>).id = Not(excludeId);
    }
    await this.viewRepo.update(where, { isDefault: false });
  }

  private async unsetDefaultForWorkspace(
    workspaceId: number,
    visibility: 'private' | 'shared',
    ownerId: number | null,
    excludeId?: number,
  ): Promise<void> {
    const where: FindOptionsWhere<SavedView> = {
      workspaceId,
      scope: 'workspace',
      visibility,
      isDefault: true,
    } as FindOptionsWhere<SavedView>;
    if (ownerId == null) {
      (where as Record<string, unknown>).ownerId = IsNull();
    } else {
      (where as Record<string, unknown>).ownerId = ownerId;
    }
    if (excludeId) {
      (where as Record<string, unknown>).id = Not(excludeId);
    }
    await this.viewRepo.update(where, { isDefault: false });
  }
}
