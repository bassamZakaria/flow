import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Label } from '@/data-service/entities/label/label.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLabel } from '@/data-service/entities/task/task-label.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';
import { TaskLifecycleService } from '../tasks/task-lifecycle.service';
import {
  ClickUpImportComment,
  ClickUpImportLabel,
  ClickUpImportPayload,
  ClickUpImportProject,
  ClickUpImportTask,
  ClickUpImportTimeEntry,
  ClickUpImportUser,
  ClickUpImportWorkspace,
  ImportResult,
} from './types/clickup-import.types';

const SRC = 'clickup';

@Injectable()
export class ClickUpMapperService {
  constructor(private readonly lifecycle: TaskLifecycleService) {}

  /**
   * Apply a payload to the database. All operations are upserts keyed by
   * (external_source='clickup', external_id). Runs inside the provided
   * EntityManager (caller wraps in a transaction).
   */
  async apply(
    manager: EntityManager,
    payload: ClickUpImportPayload,
  ): Promise<ImportResult> {
    const result: ImportResult = {
      counts: {
        users: { created: 0, updated: 0 },
        workspaces: { created: 0, updated: 0 },
        projects: { created: 0, updated: 0 },
        labels: { created: 0, updated: 0 },
        tasks: { created: 0, updated: 0 },
        comments: { created: 0, updated: 0 },
        timeEntries: { created: 0, updated: 0 },
      },
      errors: [],
    };

    // Maps from external id → internal id (for relationships)
    const userMap = new Map<string, number>();
    const workspaceMap = new Map<string, number>();
    const projectMap = new Map<string, number>();
    const labelMap = new Map<string, number>();
    const taskMap = new Map<string, number>();

    for (const u of payload.users ?? []) {
      try {
        const id = await this.upsertUser(manager, u, result);
        userMap.set(u.id, id);
      } catch (err) {
        result.errors.push({ entity: 'user', id: u.id, message: (err as Error).message });
      }
    }

    for (const w of payload.workspaces ?? []) {
      try {
        const id = await this.upsertWorkspace(manager, w, userMap, result);
        workspaceMap.set(w.id, id);
      } catch (err) {
        result.errors.push({ entity: 'workspace', id: w.id, message: (err as Error).message });
      }
    }

    for (const p of payload.projects ?? []) {
      try {
        const id = await this.upsertProject(manager, p, workspaceMap, result);
        projectMap.set(p.id, id);
      } catch (err) {
        result.errors.push({ entity: 'project', id: p.id, message: (err as Error).message });
      }
    }

    for (const l of payload.labels ?? []) {
      try {
        const id = await this.upsertLabel(manager, l, workspaceMap, result);
        labelMap.set(l.id, id);
      } catch (err) {
        result.errors.push({ entity: 'label', id: l.id, message: (err as Error).message });
      }
    }

    // Tasks first pass (no parent links), second pass to set parents.
    for (const t of payload.tasks ?? []) {
      try {
        const id = await this.upsertTask(manager, t, projectMap, userMap, labelMap, result);
        taskMap.set(t.id, id);
      } catch (err) {
        result.errors.push({ entity: 'task', id: t.id, message: (err as Error).message });
      }
    }

    // Resolve parent links
    for (const t of payload.tasks ?? []) {
      if (t.parentId && taskMap.has(t.parentId) && taskMap.has(t.id)) {
        await manager.update(
          Task,
          { id: taskMap.get(t.id) },
          { parentTaskId: taskMap.get(t.parentId)! },
        );
      }
    }

    for (const c of payload.comments ?? []) {
      try {
        await this.upsertComment(manager, c, taskMap, userMap, result);
      } catch (err) {
        result.errors.push({ entity: 'comment', id: c.id, message: (err as Error).message });
      }
    }

    for (const e of payload.timeEntries ?? []) {
      try {
        await this.upsertTimeEntry(manager, e, taskMap, userMap, result);
      } catch (err) {
        result.errors.push({ entity: 'timeEntry', id: e.id, message: (err as Error).message });
      }
    }

    return result;
  }

  // ------------------------------------------------------------------
  // Individual upserts
  // ------------------------------------------------------------------

  private async upsertUser(
    manager: EntityManager,
    u: ClickUpImportUser,
    result: ImportResult,
  ): Promise<number> {
    const existing = await manager.findOne(User, {
      where: { externalSource: SRC, externalId: u.id },
    });
    if (existing) {
      existing.email = u.email ?? existing.email;
      if (u.firstName) existing.firstName = u.firstName;
      if (u.lastName) existing.lastName = u.lastName;
      if (u.avatarUrl !== undefined) existing.avatarUrl = u.avatarUrl;
      await manager.save(User, existing);
      result.counts.users.updated++;
      return existing.id;
    }
    const created = manager.create(User, {
      email: u.email,
      firstName: u.firstName ?? u.username ?? u.email.split('@')[0],
      lastName: u.lastName ?? '',
      avatarUrl: u.avatarUrl ?? null,
      isActive: true,
      externalSource: SRC,
      externalId: u.id,
    });
    const saved = await manager.save(User, created);
    result.counts.users.created++;
    return saved.id;
  }

  private async upsertWorkspace(
    manager: EntityManager,
    w: ClickUpImportWorkspace,
    userMap: Map<string, number>,
    result: ImportResult,
  ): Promise<number> {
    const existing = await manager.findOne(Workspace, {
      where: { externalSource: SRC, externalId: w.id },
    });
    if (existing) {
      existing.name = w.name ?? existing.name;
      if (w.description !== undefined) existing.description = w.description;
      if (w.color) existing.color = w.color;
      await manager.save(Workspace, existing);
      result.counts.workspaces.updated++;
      return existing.id;
    }
    const ownerId = w.ownerId ? userMap.get(w.ownerId) : undefined;
    if (!ownerId) {
      throw new Error(`Workspace "${w.name}" has no resolvable owner (need users imported first)`);
    }
    const slug = w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
    const created = manager.create(Workspace, {
      name: w.name,
      description: w.description ?? null,
      slug: `${slug}-${w.id.slice(0, 6)}`,
      color: w.color ?? '#6366F1',
      ownerId,
      externalSource: SRC,
      externalId: w.id,
    });
    const saved = await manager.save(Workspace, created);
    await manager.save(
      Space,
      manager.create(Space, {
        workspaceId: saved.id,
        name: 'General',
        color: '#6366F1',
        position: 0,
      }),
    );
    result.counts.workspaces.created++;
    return saved.id;
  }

  private async upsertProject(
    manager: EntityManager,
    p: ClickUpImportProject,
    workspaceMap: Map<string, number>,
    result: ImportResult,
  ): Promise<number> {
    const existing = await manager.findOne(Project, {
      where: { externalSource: SRC, externalId: p.id },
    });
    if (existing) {
      existing.name = p.name ?? existing.name;
      if (p.description !== undefined) existing.description = p.description;
      if (p.color) existing.color = p.color;
      await manager.save(Project, existing);
      result.counts.projects.updated++;
      return existing.id;
    }

    const workspaceId = workspaceMap.get(p.workspaceId);
    if (!workspaceId) {
      throw new Error(`Project "${p.name}" references unknown workspace ${p.workspaceId}`);
    }

    const defaultSpace = await manager.findOne(Space, {
      where: { workspaceId },
      order: { position: 'ASC' },
    });
    if (!defaultSpace) {
      throw new Error(`Workspace ${p.workspaceId} has no space to host imported projects`);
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

    result.counts.projects.created++;
    return savedProject.id;
  }

  private async upsertLabel(
    manager: EntityManager,
    l: ClickUpImportLabel,
    workspaceMap: Map<string, number>,
    result: ImportResult,
  ): Promise<number> {
    const existing = await manager.findOne(Label, {
      where: { externalSource: SRC, externalId: l.id },
    });
    if (existing) {
      existing.name = l.name;
      if (l.color) existing.color = l.color;
      await manager.save(Label, existing);
      result.counts.labels.updated++;
      return existing.id;
    }
    const workspaceId = workspaceMap.get(l.workspaceId);
    if (!workspaceId) throw new Error(`Label "${l.name}" references unknown workspace ${l.workspaceId}`);
    const saved = await manager.save(
      Label,
      manager.create(Label, {
        workspaceId,
        name: l.name,
        color: l.color ?? '#6366F1',
        externalSource: SRC,
        externalId: l.id,
      }),
    );
    result.counts.labels.created++;
    return saved.id;
  }

  private async upsertTask(
    manager: EntityManager,
    t: ClickUpImportTask,
    projectMap: Map<string, number>,
    userMap: Map<string, number>,
    labelMap: Map<string, number>,
    result: ImportResult,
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

      // Sync labels
      if (t.labelIds) {
        await manager.delete(TaskLabel, { taskId: existing.id });
        for (const lid of t.labelIds) {
          const internalLabelId = labelMap.get(lid);
          if (internalLabelId) {
            await manager.save(
              TaskLabel,
              manager.create(TaskLabel, { taskId: existing.id, labelId: internalLabelId }),
            );
          }
        }
      }
      result.counts.tasks.updated++;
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

    // Reserve task number atomically
    await manager.query('UPDATE project SET task_sequence = task_sequence + 1 WHERE id = ?', [projectId]);
    const row = (await manager.query('SELECT task_sequence AS n FROM project WHERE id = ?', [projectId])) as Array<{ n: number }>;
    const taskNumber = row[0]?.n ?? 1;

    const task = manager.create(Task, {
      projectId,
      boardColumnId: columnId,
      taskNumber,
      title: t.title,
      description: t.description ?? null,
      type: (t.type as TaskType) ?? TaskType.Task,
      priority: (t.priority as TaskPriority) ?? TaskPriority.None,
      creatorId: t.creatorId ? userMap.get(t.creatorId) ?? null : null,
      dueDate: t.dueDate ? new Date(t.dueDate) : null,
      startDate: t.startDate ? new Date(t.startDate) : null,
      position: 1000,
      overallStatus: TaskOverallStatus.Todo,
      externalSource: SRC,
      externalId: t.id,
    });
    const saved = await manager.save(Task, task);

    if (t.labelIds) {
      for (const lid of t.labelIds) {
        const internalLabelId = labelMap.get(lid);
        if (internalLabelId) {
          await manager.save(
            TaskLabel,
            manager.create(TaskLabel, { taskId: saved.id, labelId: internalLabelId }),
          );
        }
      }
    }

    await this.lifecycle.initializeLifecycle(manager, saved);

    result.counts.tasks.created++;
    return saved.id;
  }

  private async upsertComment(
    manager: EntityManager,
    c: ClickUpImportComment,
    taskMap: Map<string, number>,
    userMap: Map<string, number>,
    result: ImportResult,
  ): Promise<void> {
    const existing = await manager.findOne(TaskComment, {
      where: { uuid: c.id }, // we don't store external_id on comments; fall back to content match
    });
    const taskId = taskMap.get(c.taskId);
    if (!taskId) throw new Error(`Comment references unknown task ${c.taskId}`);
    const authorId = c.authorId ? userMap.get(c.authorId) ?? null : null;

    if (existing) {
      existing.content = c.content;
      await manager.save(TaskComment, existing);
      result.counts.comments.updated++;
      return;
    }
    await manager.save(
      TaskComment,
      manager.create(TaskComment, { taskId, authorId, content: c.content }),
    );
    result.counts.comments.created++;
  }

  private async upsertTimeEntry(
    manager: EntityManager,
    e: ClickUpImportTimeEntry,
    taskMap: Map<string, number>,
    userMap: Map<string, number>,
    result: ImportResult,
  ): Promise<void> {
    const existing = await manager.findOne(TimeEntry, {
      where: { externalSource: SRC, externalId: e.id },
    });
    const taskId = taskMap.get(e.taskId);
    if (!taskId) throw new Error(`TimeEntry references unknown task ${e.taskId}`);
    const userId = userMap.get(e.userId);
    if (!userId) throw new Error(`TimeEntry references unknown user ${e.userId}`);

    const startTime = new Date(e.startTime);
    const endTime = e.endTime ? new Date(e.endTime) : null;
    const durationMinutes =
      e.durationMinutes ??
      (endTime ? Math.max(1, Math.round((endTime.getTime() - startTime.getTime()) / 60000)) : null);

    if (existing) {
      existing.description = e.description ?? existing.description;
      existing.startTime = startTime;
      existing.endTime = endTime;
      existing.durationMinutes = durationMinutes;
      await manager.save(TimeEntry, existing);
      result.counts.timeEntries.updated++;
      return;
    }
    await manager.save(
      TimeEntry,
      manager.create(TimeEntry, {
        taskId,
        userId,
        description: e.description ?? null,
        startTime,
        endTime,
        durationMinutes,
        isManual: true,
        externalSource: SRC,
        externalId: e.id,
      }),
    );
    result.counts.timeEntries.created++;
  }
}
