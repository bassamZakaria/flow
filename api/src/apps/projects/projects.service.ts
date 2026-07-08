import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, IsNull, Not, Repository } from 'typeorm';
import { Project } from '@/data-service/entities/project/project.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { ActivityAction, WorkspaceRole } from '@/common/enums/domain.enums';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AllowlistsService } from '../allowlists/allowlists.service';
import { UsersService } from '../users/users.service';
import { SpacesService } from '../spaces/spaces.service';
import { FoldersService } from '../spaces/folders.service';
import { ActivityService } from '../activity/activity.service';
import { CreateProjectDto } from './dtos/create-project.dto';
import { UpdateProjectDto } from './dtos/update-project.dto';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

const DEFAULT_COLUMNS = [
  { name: 'Backlog', color: '#94A3B8', position: 0 },
  { name: 'In Progress', color: '#3B82F6', position: 1 },
  { name: 'Review', color: '#F59E0B', position: 2 },
  { name: 'Done', color: '#10B981', position: 3 },
];

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project) private readonly projectRepo: Repository<Project>,
    @InjectRepository(Workflow) private readonly workflowRepo: Repository<Workflow>,
    @InjectRepository(WorkflowAssignment) private readonly workflowAssignments: Repository<WorkflowAssignment>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly workspacesService: WorkspacesService,
    private readonly usersService: UsersService,
    private readonly spacesService: SpacesService,
    private readonly foldersService: FoldersService,
    private readonly activityService: ActivityService,
    private readonly allowlists: AllowlistsService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateProjectDto): Promise<Project> {
    const workspace = await this.workspacesService.findByUuid(dto.workspaceUuid);
    const createdBy = dto.createdByUuid ? await this.usersService.findByUuid(dto.createdByUuid) : null;
    const space = await this.spacesService.findByUuid(dto.spaceUuid);
    if (space.workspaceId !== workspace.id) {
      ExceptionUtility.badRequest('Space does not belong to the target workspace');
    }
    const folder = dto.folderUuid ? await this.foldersService.findByUuid(dto.folderUuid) : null;
    if (folder && folder.spaceId !== space.id) {
      ExceptionUtility.badRequest('Folder does not belong to the target space');
    }

    const created = await this.dataSource.transaction(async (manager) => {
      const project = manager.create(Project, {
        workspaceId: workspace.id,
        name: dto.name,
        description: dto.description ?? null,
        key: dto.key.toUpperCase(),
        color: dto.color ?? '#6366F1',
        status: dto.status ?? undefined,
        createdById: createdBy?.id ?? null,
        spaceId: space.id,
        folderId: folder?.id ?? null,
        taskSequence: 0,
      });
      const savedProject = await manager.save(Project, project);

      const board = manager.create(Board, {
        projectId: savedProject.id,
        name: 'Kanban',
        isDefault: true,
      });
      const savedBoard = await manager.save(Board, board);

      const columns = DEFAULT_COLUMNS.map((c) =>
        manager.create(BoardColumn, { boardId: savedBoard.id, ...c }),
      );
      await manager.save(BoardColumn, columns);

      savedProject.defaultBoardId = savedBoard.id;
      const finalProject = await manager.save(Project, savedProject);

      const systemWorkflow = await manager.findOne(Workflow, {
        where: { workspaceId: workspace.id, isSystem: true },
      });
      if (systemWorkflow?.currentVersionId) {
        await manager.save(WorkflowAssignment, manager.create(WorkflowAssignment, {
          projectId: finalProject.id,
          workflowId: systemWorkflow.id,
          workflowVersionId: systemWorkflow.currentVersionId,
        }));
      }

      return finalProject;
    });
    await this.audit.log({
      action: AuditAction.ProjectCreated,
      resourceType: 'Project',
      resourceUuid: created.uuid,
      metadata: { name: created.name },
    });
    return created;
  }

  async findAllForWorkspace(
    workspaceUuid: string,
    dto: PaginationDto,
    caller?: { email?: string | null; role?: string | null },
  ): Promise<{ items: Project[]; meta: { page: number; pageSize: number; total: number } }> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    const [items, total] = await this.projectRepo.findAndCount({
      where: { workspaceId: workspace.id },
      order: { createdAt: 'DESC' },
      skip: dto.skip,
      take: dto.take,
    });
    if (caller && caller.role !== WorkspaceRole.Owner && caller.role !== WorkspaceRole.Admin) {
      const projectAllowed = await this.allowlists.filterAllowedUuids(
        AllowlistResourceType.Project,
        items.map((p) => p.uuid),
        caller.email ?? null,
      );
      const spaceUuids = await this.spaceUuidsForProjects(items);
      const spaceAllowed = await this.allowlists.filterAllowedUuids(
        AllowlistResourceType.Space,
        Array.from(new Set(Array.from(spaceUuids.values()).filter(Boolean) as string[])),
        caller.email ?? null,
      );
      const filtered = items.filter((p) => {
        if (!projectAllowed.has(p.uuid)) return false;
        const sUuid = spaceUuids.get(p.uuid);
        if (sUuid && !spaceAllowed.has(sUuid)) return false;
        return true;
      });
      return {
        items: filtered,
        meta: { page: dto.page, pageSize: dto.pageSize, total: filtered.length },
      };
    }
    return { items, meta: { page: dto.page, pageSize: dto.pageSize, total } };
  }

  private async spaceUuidsForProjects(
    projects: Project[],
  ): Promise<Map<string, string | null>> {
    const out = new Map<string, string | null>();
    if (projects.length === 0) return out;
    const spaceIds = Array.from(
      new Set(projects.map((p) => p.spaceId).filter((id): id is number => typeof id === 'number')),
    );
    const idToUuid = new Map<number, string>();
    if (spaceIds.length > 0) {
      const placeholders = spaceIds.map((_, i) => `$${i + 1}`).join(',');
      const rows = (await this.projectRepo.manager.query(
        `SELECT id, uuid FROM space WHERE id IN (${placeholders})`,
        spaceIds,
      )) as Array<{ id: number; uuid: string }>;
      for (const r of rows) idToUuid.set(r.id, r.uuid);
    }
    for (const p of projects) {
      out.set(p.uuid, p.spaceId ? idToUuid.get(p.spaceId) ?? null : null);
    }
    return out;
  }

  async findByUuid(uuid: string): Promise<Project> {
    const project = await this.projectRepo.findOne({ where: { uuid } });
    if (!project) ExceptionUtility.notFound('Project', uuid);
    return project!;
  }

  async update(uuid: string, dto: UpdateProjectDto): Promise<Project> {
    const project = await this.findByUuid(uuid);
    const before = {
      name: project.name,
      description: project.description ?? null,
      key: project.key,
      color: project.color,
      status: project.status,
      spaceId: project.spaceId,
      folderId: project.folderId ?? null,
    };
    let newSpaceId = project.spaceId;
    if (dto.spaceUuid) {
      const space = await this.spacesService.findByUuid(dto.spaceUuid);
      if (space.workspaceId !== project.workspaceId) {
        ExceptionUtility.badRequest("Space does not belong to the project's workspace");
      }
      newSpaceId = space.id;
    }
    Object.assign(project, {
      ...dto,
      key: dto.key ? dto.key.toUpperCase() : project.key,
      spaceId: newSpaceId,
    });
    const saved = await this.projectRepo.save(project);
    const after = {
      name: saved.name,
      description: saved.description ?? null,
      key: saved.key,
      color: saved.color,
      status: saved.status,
      spaceId: saved.spaceId,
      folderId: saved.folderId ?? null,
    };
    // PR8: diff-log changed fields only.
    const changed: Record<string, { old: unknown; new: unknown }> = {};
    for (const k of Object.keys(before) as Array<keyof typeof before>) {
      if (before[k] !== after[k]) changed[k] = { old: before[k], new: after[k] };
    }
    if (Object.keys(changed).length > 0) {
      await this.activityService.log({
        entityType: 'project',
        entityId: saved.id,
        action: ActivityAction.Updated,
        projectId: saved.id,
        workspaceId: saved.workspaceId,
        oldValue: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.old])),
        newValue: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.new])),
        metadata: { fields: Object.keys(changed) },
      });
      await this.audit.log({
        action: AuditAction.ProjectUpdated,
        resourceType: 'Project',
        resourceUuid: saved.uuid,
        metadata: { changed },
      });
    }
    return saved;
  }

  async remove(uuid: string): Promise<void> {
    const project = await this.findByUuid(uuid);
    await this.dataSource.transaction(async (manager) => {
      // A soft delete doesn't fire the FK CASCADE on clickup_list_mapping, so
      // remove any ClickUp list mappings pointing at this project explicitly —
      // otherwise the sync keeps writing into a hidden project. Restore does NOT
      // recreate the mapping (re-add the list in ClickUp settings if wanted).
      await manager.query('DELETE FROM clickup_list_mapping WHERE project_id = $1', [project.id]);
      await manager.softRemove(Project, project);
    });
    await this.activityService.log({
      entityType: 'project',
      entityId: project.id,
      action: ActivityAction.Deleted,
      projectId: project.id,
      workspaceId: project.workspaceId,
      oldValue: { name: project.name, key: project.key },
    });
    await this.audit.log({
      action: AuditAction.ProjectDeleted,
      resourceType: 'Project',
      resourceUuid: project.uuid,
      metadata: { name: project.name },
    });
  }

  /** Soft-deleted projects for a workspace, newest-deleted first (Trash view). */
  async listTrash(workspaceUuid: string): Promise<Project[]> {
    const workspace = await this.workspacesService.findByUuid(workspaceUuid);
    return this.projectRepo.find({
      where: { workspaceId: workspace.id, deletedAt: Not(IsNull()) } as FindOptionsWhere<Project>,
      order: { deletedAt: 'DESC' },
      withDeleted: true,
    });
  }

  async restore(uuid: string): Promise<Project> {
    const project = await this.projectRepo.findOne({ where: { uuid }, withDeleted: true });
    if (!project) ExceptionUtility.notFound('Project', uuid);
    if (!project!.deletedAt) ExceptionUtility.badRequest('Project is not deleted');
    await this.projectRepo.recover(project!);
    const restored = await this.projectRepo.findOne({ where: { uuid } });
    if (!restored) ExceptionUtility.notFound('Project', uuid);
    await this.activityService.log({
      entityType: 'project',
      entityId: restored!.id,
      action: ActivityAction.Updated,
      projectId: restored!.id,
      workspaceId: restored!.workspaceId,
      oldValue: { deletedAt: project!.deletedAt },
      newValue: { deletedAt: null },
      metadata: { action: 'restore' },
    });
    await this.audit.log({
      action: AuditAction.ProjectRestored,
      resourceType: 'Project',
      resourceUuid: restored!.uuid,
      metadata: { name: restored!.name },
    });
    return restored!;
  }

  /**
   * Atomically reserve the next task number for a project.
   * Must be called inside a transaction (the manager handles row locking).
   */
  async reserveNextTaskNumber(projectId: number, manager: { query: (sql: string, params?: unknown[]) => Promise<unknown> }): Promise<number> {
    // Postgres `UPDATE … RETURNING` is atomic per row, so we don't need a
    // separate SELECT and there's no race even under concurrent callers. The
    // TypeORM manager.query()` returns `[rows, rowCount]` for RETURNING queries —
    // normalise both shapes.
    const result = (await manager.query(
      'UPDATE project SET task_sequence = task_sequence + 1 WHERE id = $1 RETURNING task_sequence AS n',
      [projectId],
    )) as unknown;
    const rows = Array.isArray(result) && Array.isArray(result[0])
      ? (result[0] as Array<{ n: number }>)
      : (result as Array<{ n: number }>);
    return rows[0]?.n ?? 1;
  }
}
