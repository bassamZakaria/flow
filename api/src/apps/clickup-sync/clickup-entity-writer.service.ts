import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Space } from '@/data-service/entities/space.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { TaskOverallStatus, TaskPriority, TaskType } from '@/common/enums/domain.enums';
import { TaskLifecycleService } from '../tasks/task-lifecycle.service';

const SRC = 'clickup';

/** Narrow project shape the live sync feeds in when materialising a Flow project from a ClickUp list. */
export interface ClickupProjectInput {
  id: string;
  workspaceId: string;
  name: string;
  description?: string | null;
  color?: string;
  key?: string;
}

/** Narrow task shape the live sync runner feeds in when creating a Flow task from a ClickUp task. */
export interface ClickupTaskInput {
  id: string;
  projectId: string;
  title: string;
  description?: string | null;
  type?: string;
  priority?: string;
  overallStatus?: string;
  creatorId?: string;
  assigneeId?: string;
  dueDate?: string | Date;
  startDate?: string | Date;
  estimatedTotalMinutes?: number;
}

/**
 * Writes Flow projects/tasks from ClickUp entities, upserting by
 * (external_source='clickup', external_id). Extracted from the retired file-import
 * feature — the live ClickUp sync is now its only consumer.
 */
@Injectable()
export class ClickupEntityWriterService {
  constructor(private readonly lifecycle: TaskLifecycleService) {}

  /**
   * Upsert a Flow project for a ClickUp list. `workspaceMap` binds the incoming
   * `workspaceId` (or the `__default__` sentinel) to the caller's Flow workspace id.
   * Returns the Flow project id.
   */
  async upsertProject(
    manager: EntityManager,
    p: ClickupProjectInput,
    workspaceMap: Map<string, number>,
  ): Promise<number> {
    const existing = await manager.findOne(Project, {
      where: { externalSource: SRC, externalId: p.id },
    });
    if (existing) {
      existing.name = p.name ?? existing.name;
      if (p.description !== undefined) existing.description = p.description;
      if (p.color) existing.color = p.color;
      await manager.save(Project, existing);
      return existing.id;
    }

    const workspaceId = workspaceMap.get(p.workspaceId) ?? workspaceMap.get('__default__');
    if (!workspaceId) {
      throw new Error(`Project "${p.name}" cannot be created: no target workspace bound`);
    }

    const defaultSpace = await manager.findOne(Space, {
      where: { workspaceId },
      order: { position: 'ASC' },
    });
    if (!defaultSpace) {
      throw new Error(`Workspace ${p.workspaceId} has no space to host synced projects`);
    }

    const key = (p.key ?? p.name.substring(0, 4)).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const created = manager.create(Project, {
      workspaceId,
      spaceId: defaultSpace.id,
      name: p.name,
      description: p.description ?? null,
      key: key || 'PROJ',
      color: p.color ?? '#6366F1',
      taskSequence: 0,
      externalSource: SRC,
      externalId: p.id,
    });
    const savedProject = await manager.save(Project, created);

    // Auto-create default board + columns (same as ProjectsService.create)
    const board = await manager.save(
      Board,
      manager.create(Board, { projectId: savedProject.id, name: 'Kanban', isDefault: true }),
    );
    const cols = [
      { name: 'Backlog', color: '#94A3B8', position: 0 },
      { name: 'In Progress', color: '#3B82F6', position: 1 },
      { name: 'Review', color: '#F59E0B', position: 2 },
      { name: 'Done', color: '#10B981', position: 3 },
    ].map((c) => manager.create(BoardColumn, { boardId: board.id, ...c }));
    await manager.save(BoardColumn, cols);
    savedProject.defaultBoardId = board.id;
    await manager.save(Project, savedProject);

    const systemWorkflow = await manager.findOne(Workflow, {
      where: { workspaceId, isSystem: true },
    });
    if (systemWorkflow?.currentVersionId) {
      await manager.save(
        WorkflowAssignment,
        manager.create(WorkflowAssignment, {
          projectId: savedProject.id,
          workflowId: systemWorkflow.id,
          workflowVersionId: systemWorkflow.currentVersionId,
        }),
      );
    }

    return savedProject.id;
  }

  /**
   * Upsert a Flow task for a ClickUp task. `projectMap` binds the incoming
   * `projectId` to a Flow project id; `userMap` resolves creator/assignee ids.
   * Returns the Flow task id.
   */
  async upsertTask(
    manager: EntityManager,
    t: ClickupTaskInput,
    projectMap: Map<string, number>,
    userMap: Map<string, number>,
  ): Promise<number> {
    const existing = await manager.findOne(Task, {
      where: { externalSource: SRC, externalId: t.id },
    });
    if (existing) {
      existing.title = t.title ?? existing.title;
      if (t.description !== undefined) existing.description = t.description;
      if (t.priority) existing.priority = t.priority as TaskPriority;
      if (t.dueDate) existing.dueDate = new Date(t.dueDate);
      if (t.startDate) existing.startDate = new Date(t.startDate);
      await manager.save(Task, existing);
      return existing.id;
    }

    const projectId = projectMap.get(t.projectId);
    if (!projectId) throw new Error(`Task "${t.title}" references unknown project ${t.projectId}`);

    // Pick the project's default board's first column
    const project = await manager.findOne(Project, { where: { id: projectId } });
    let columnId: number | null = null;
    if (project?.defaultBoardId) {
      const firstCol = await manager.findOne(BoardColumn, {
        where: { boardId: project.defaultBoardId },
        order: { position: 'ASC' },
      });
      columnId = firstCol?.id ?? null;
    }

    // Reserve task number atomically. TypeORM's `manager.query` returns
    // `[rows, rowCount]` for `UPDATE … RETURNING`, so normalise both shapes.
    const seqResult = (await manager.query(
      'UPDATE project SET task_sequence = task_sequence + 1 WHERE id = $1 RETURNING task_sequence AS n',
      [projectId],
    )) as unknown;
    const rows =
      Array.isArray(seqResult) && Array.isArray(seqResult[0])
        ? (seqResult[0] as Array<{ n: number }>)
        : (seqResult as Array<{ n: number }>);
    const taskNumber = rows[0]?.n ?? 1;

    const task = manager.create(Task, {
      projectId,
      boardColumnId: columnId,
      taskNumber,
      title: t.title,
      description: t.description ?? null,
      type: (t.type as TaskType) ?? TaskType.Task,
      priority: (t.priority as TaskPriority) ?? TaskPriority.None,
      creatorId: t.creatorId ? userMap.get(t.creatorId) ?? null : null,
      assigneeId: t.assigneeId ? userMap.get(t.assigneeId) ?? null : null,
      dueDate: t.dueDate ? new Date(t.dueDate) : null,
      startDate: t.startDate ? new Date(t.startDate) : null,
      estimatedTotalMinutes: t.estimatedTotalMinutes ?? 0,
      position: 1000,
      overallStatus: (t.overallStatus as TaskOverallStatus) ?? TaskOverallStatus.Todo,
      externalSource: SRC,
      externalId: t.id,
    });
    const saved = await manager.save(Task, task);

    await this.lifecycle.initializeLifecycle(manager, saved);

    return saved.id;
  }
}
