import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { LifecycleStepStatus, TaskOverallStatus } from '@/common/enums/domain.enums';

export interface MigrationPreview {
  added: WorkflowStep[];
  removed: WorkflowStep[];
  renamed: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  kept: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  currentMappable: boolean;
  /** Surviving steps in the target version, in position order, for the picker. */
  targetSteps: WorkflowStep[];
  /** Removed steps that have ≥1 active task on them in this scope. */
  removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
}

export interface ProjectMigrationPreview {
  /**
   * Project-wide rollup of removed steps that have at least one in-flight task
   * parked on them. The picker reads from this — *not* from any single task's
   * `preview.removedWithUsage`, which is filtered per-task and may miss rows.
   */
  aggregateRemovedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
  tasks: Array<{ taskUuid: string; taskTitle: string; preview: MigrationPreview }>;
}

export interface WorkflowMigrationProjectSummary {
  projectUuid: string;
  projectName: string;
  taskUuids: string[];
  autoMigratableCount: number;
  needsMappingCount: number;
}

export interface WorkflowMigrationImpact {
  targetVersionUuid: string;
  targetSteps: WorkflowStep[];
  /** Aggregated across all assigned projects — removed steps with stranded active tasks. */
  removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
  totalTasks: number;
  autoMigratableCount: number;
  needsMappingCount: number;
  projects: WorkflowMigrationProjectSummary[];
}

export interface WorkflowMigrationFailure {
  projectUuid: string;
  projectName: string;
  error: string;
}

export interface WorkflowMigrationResult {
  migratedProjects: number;
  migratedTasks: number;
  failures: WorkflowMigrationFailure[];
}

@Injectable()
export class WorkflowMigrationService {
  private readonly logger = new Logger(WorkflowMigrationService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(TaskLifecycleStep) private readonly lifecycle: Repository<TaskLifecycleStep>,
    @InjectRepository(WorkflowStep) private readonly steps: Repository<WorkflowStep>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(WorkflowAssignment) private readonly assignments: Repository<WorkflowAssignment>,
    @InjectRepository(Workflow) private readonly workflows: Repository<Workflow>,
  ) {}

  async previewTask(workspaceId: number, taskUuid: string, targetVersionUuid: string): Promise<MigrationPreview> {
    const task = await this.tasks.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task not found');
    const project = await this.projects.findOne({ where: { id: task!.projectId } });
    if (!project || project.workspaceId !== workspaceId) ExceptionUtility.notFound('Task not found');
    if (!task!.workflowVersionId) ExceptionUtility.badRequest('Task has no workflow version');
    const targetVersion = await this.versions.findOne({ where: { uuid: targetVersionUuid } });
    if (!targetVersion) ExceptionUtility.notFound('Target version not found');

    const sourceSteps = await this.steps.find({ where: { workflowVersionId: task!.workflowVersionId! } });
    const targetStepsUnsorted = await this.steps.find({ where: { workflowVersionId: targetVersion!.id } });
    const targetSteps = [...targetStepsUnsorted].sort((a, b) => a.position - b.position);

    const sourceByUuid = new Map(sourceSteps.map(s => [s.uuid, s]));
    const targetByUuid = new Map(targetSteps.map(s => [s.uuid, s]));

    const kept: Array<{ from: WorkflowStep; to: WorkflowStep }> = [];
    const renamed: Array<{ from: WorkflowStep; to: WorkflowStep }> = [];
    for (const [uuid, src] of sourceByUuid) {
      const tgt = targetByUuid.get(uuid);
      if (!tgt) continue;
      if (src.name !== tgt.name) renamed.push({ from: src, to: tgt });
      else kept.push({ from: src, to: tgt });
    }
    const removed = sourceSteps.filter(s => !targetByUuid.has(s.uuid));
    const added = targetSteps.filter(s => !sourceByUuid.has(s.uuid));

    // The "current" step is whichever the task is parked on (Todo or Active),
    // identified by task.currentStepId — not just rows with status === Active.
    const currentLifecycle = task!.currentStepId
      ? await this.lifecycle.find({
          where: { taskId: task!.id, workflowStepId: task!.currentStepId },
          relations: { workflowStep: true },
        })
      : [];
    const currentMappable =
      currentLifecycle.length === 0 || targetByUuid.has(currentLifecycle[0].workflowStep.uuid);

    const removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }> = [];
    if (currentLifecycle.length > 0) {
      const currentStepUuid = currentLifecycle[0].workflowStep.uuid;
      for (const r of removed) {
        if (r.uuid === currentStepUuid) {
          removedWithUsage.push({ step: r, taskCount: 1 });
        }
      }
    }

    return { added, removed, renamed, kept, currentMappable, targetSteps, removedWithUsage };
  }

  async migrateTask(
    workspaceId: number,
    taskUuid: string,
    targetVersionUuid: string,
    stepMapping?: Record<string, string>,
  ): Promise<Task> {
    const preview = await this.previewTask(workspaceId, taskUuid, targetVersionUuid);

    if (stepMapping) {
      const removedUuids = new Set(preview.removed.map(s => s.uuid));
      const targetUuids = new Set(preview.targetSteps.map(s => s.uuid));
      for (const [fromUuid, toUuid] of Object.entries(stepMapping)) {
        if (!removedUuids.has(fromUuid)) {
          ExceptionUtility.badRequest(
            `Mapping key ${fromUuid} is not a removed step in the target version`,
          );
        }
        if (!targetUuids.has(toUuid)) {
          ExceptionUtility.badRequest(
            `Mapping destination ${toUuid} does not exist in the target version`,
          );
        }
      }
    }

    return this.dataSource.transaction(async (tx) => {
      const task = await tx.findOne(Task, { where: { uuid: taskUuid } });
      const targetVersion = await tx.findOne(WorkflowVersion, { where: { uuid: targetVersionUuid } });
      const targetSteps = await tx.find(WorkflowStep, {
        where: { workflowVersionId: targetVersion!.id }, order: { position: 'ASC' },
      });
      const targetByUuid = new Map(targetSteps.map(s => [s.uuid, s]));
      const oldRows = await tx.find(TaskLifecycleStep, {
        where: { taskId: task!.id }, relations: { workflowStep: true },
      });
      const oldByUuid = new Map(oldRows.map(r => [r.workflowStep.uuid, r]));
      // The "current" row may now be Todo or Active — identify it via currentStepId.
      const oldActive = task!.currentStepId
        ? oldRows.find(r => r.workflowStepId === task!.currentStepId) ?? null
        : oldRows.find(r => r.status === LifecycleStepStatus.Active) ?? null;

      const activeStepUuid = oldActive?.workflowStep.uuid ?? null;
      const activeMappedToUuid =
        activeStepUuid && !targetByUuid.has(activeStepUuid)
          ? stepMapping?.[activeStepUuid] ?? null
          : null;
      if (activeStepUuid && !targetByUuid.has(activeStepUuid) && !activeMappedToUuid) {
        ExceptionUtility.badRequest(
          `No mapping provided for removed step "${oldActive!.workflowStep.name}"`,
        );
      }

      await tx.delete(TaskLifecycleStep, { taskId: task!.id });

      const newRows = targetSteps.map((s, idx) => {
        if (activeMappedToUuid && activeMappedToUuid === s.uuid) {
          return tx.create(TaskLifecycleStep, {
            taskId: task!.id, workflowStepId: s.id, position: idx,
            // Preserve the current row's status (Todo or Active) across the migration.
            status: oldActive!.status,
            attemptNumber: oldActive!.attemptNumber ?? 1,
            assigneeIds: oldActive!.assigneeIds ?? null,
            estimatedMinutes: oldActive!.estimatedMinutes ?? null,
            timeSpentMinutes: oldActive!.timeSpentMinutes ?? 0,
            enteredAt: oldActive!.enteredAt ?? new Date(),
            completedAt: null,
          });
        }
        const old = oldByUuid.get(s.uuid);
        return tx.create(TaskLifecycleStep, {
          taskId: task!.id, workflowStepId: s.id, position: idx,
          status: old?.status ?? LifecycleStepStatus.Todo,
          attemptNumber: old?.attemptNumber ?? 1,
          assigneeIds: old?.assigneeIds ?? null,
          estimatedMinutes: old?.estimatedMinutes ?? null,
          timeSpentMinutes: old?.timeSpentMinutes ?? 0,
          enteredAt: old?.enteredAt ?? null,
          completedAt: old?.completedAt ?? null,
        });
      });
      await tx.save(TaskLifecycleStep, newRows);

      if (activeMappedToUuid && oldActive) {
        // Current step was removed → moved to its mapped destination.
        const destStep = targetByUuid.get(activeMappedToUuid)!;
        await tx.save(TaskStatusLog, tx.create(TaskStatusLog, {
          taskId: task!.id,
          fromWorkflowStepId: oldActive.workflowStepId,
          toWorkflowStepId: destStep.id,
          changedAt: new Date(),
        }));
        task!.currentStepId = destStep.id;
        task!.currentPhaseId = destStep.workflowPhaseId;
      } else if (activeStepUuid) {
        // Current step survives in the target version (same uuid). Its lifecycle
        // row was deleted and recreated with a NEW id, so we MUST re-point
        // currentStepId at that new row — otherwise it dangles on the old
        // version's step and startStep()/enforceConnections break.
        const survivingStep = targetByUuid.get(activeStepUuid);
        if (survivingStep) {
          task!.currentStepId = survivingStep.id;
          task!.currentPhaseId = survivingStep.workflowPhaseId;
        }
      }

      task!.workflowVersionId = targetVersion!.id;
      await tx.save(Task, task!);
      return task!;
    });
  }

  async previewProject(
    workspaceId: number,
    projectUuid: string,
    targetVersionUuid: string,
  ): Promise<ProjectMigrationPreview> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project || project.workspaceId !== workspaceId) ExceptionUtility.notFound('Project not found');

    const targetVersion = await this.versions.findOne({ where: { uuid: targetVersionUuid } });
    if (!targetVersion) ExceptionUtility.notFound('Target workflow version not found');

    const inFlightTasks = await this.tasks.find({
      where: {
        projectId: project!.id,
        workflowVersionId: Not(IsNull()),
        overallStatus: Not(TaskOverallStatus.Done),
      },
    });
    const tasksNeedingMigration = inFlightTasks.filter(
      (t) => t.workflowVersionId !== targetVersion!.id,
    );

    const tasks: Array<{ taskUuid: string; taskTitle: string; preview: MigrationPreview }> = [];
    const aggregateUsage = new Map<string, { step: WorkflowStep; taskCount: number }>();
    for (const task of tasksNeedingMigration) {
      const preview = await this.previewTask(workspaceId, task.uuid, targetVersionUuid);
      tasks.push({ taskUuid: task.uuid, taskTitle: task.title, preview });
      for (const usage of preview.removedWithUsage) {
        const existing = aggregateUsage.get(usage.step.uuid);
        if (existing) existing.taskCount += usage.taskCount;
        else aggregateUsage.set(usage.step.uuid, { step: usage.step, taskCount: usage.taskCount });
      }
    }
    const aggregateRemovedWithUsage = Array.from(aggregateUsage.values());
    // Per-task `preview.removedWithUsage` is intentionally left untouched so the
    // FE picker reads the project-wide aggregate from `aggregateRemovedWithUsage`
    // instead of stitching it together from `tasks[0]`. The per-task field still
    // carries that single task's own removed-step usage.
    return { aggregateRemovedWithUsage, tasks };
  }

  async migrateProjectTasks(
    workspaceId: number,
    projectUuid: string,
    targetVersionUuid: string,
    taskUuids: string[],
    stepMapping?: Record<string, string>,
  ): Promise<void> {
    const project = await this.projects.findOne({ where: { uuid: projectUuid } });
    if (!project || project.workspaceId !== workspaceId) ExceptionUtility.notFound('Project not found');

    const tasks = await this.tasks.find({
      where: { uuid: In(taskUuids), projectId: project!.id },
    });

    if (tasks.length !== taskUuids.length) {
      ExceptionUtility.badRequest('One or more task UUIDs do not belong to this project');
    }

    // Each `migrateTask` call opens its own transaction internally, so wrapping
    // this loop in another `dataSource.transaction(...)` would create a NEW
    // outer connection that does nothing — the inner txn would still commit
    // independently. We accept per-task atomicity (each task either fully
    // migrates or doesn't) and surface partial progress at the workflow level
    // via `migrateWorkflowTasks`'s `failures` field.
    for (const task of tasks) {
      await this.migrateTask(workspaceId, task.uuid, targetVersionUuid, stepMapping);
    }

    const targetVersion = await this.versions.findOne({ where: { uuid: targetVersionUuid } });
    const assignment = await this.assignments.findOne({ where: { projectId: project!.id } });
    if (
      targetVersion
      && assignment
      && assignment.workflowId === targetVersion.workflowId
      && assignment.workflowVersionId !== targetVersion.id
    ) {
      const remainingOnOldVersion = await this.tasks
        .createQueryBuilder('t')
        .where('t.projectId = :pid', { pid: project!.id })
        .andWhere('t.workflowVersionId IS NOT NULL')
        .andWhere('t.workflowVersionId != :v', { v: targetVersion.id })
        .andWhere('t.overallStatus != :done', { done: TaskOverallStatus.Done })
        .getCount();
      if (remainingOnOldVersion === 0) {
        assignment.workflowVersionId = targetVersion.id;
        await this.assignments.save(assignment);
      }
    }
  }

  /**
   * Workflow-level impact: aggregates per-project preview into a single rollup
   * so the workflow editor can show "X tasks across N projects, Y need step
   * mapping" right after publish, with one global mapping that applies to all
   * stranded tasks regardless of which project they belong to.
   */
  async previewWorkflow(
    workspaceId: number,
    workflowUuid: string,
    targetVersionUuid: string,
  ): Promise<WorkflowMigrationImpact> {
    const workflow = await this.workflows.findOne({ where: { uuid: workflowUuid, workspaceId } });
    if (!workflow) ExceptionUtility.notFound('Workflow not found');

    const targetVersion = await this.versions.findOne({ where: { uuid: targetVersionUuid } });
    if (!targetVersion || targetVersion.workflowId !== workflow!.id) {
      ExceptionUtility.notFound('Target workflow version not found');
    }

    const targetStepsUnsorted = await this.steps.find({ where: { workflowVersionId: targetVersion!.id } });
    const targetSteps = [...targetStepsUnsorted].sort((a, b) => a.position - b.position);
    const targetStepUuids = new Set(targetSteps.map(s => s.uuid));

    const assignments = await this.assignments.find({
      where: { workflowId: workflow!.id },
      relations: { project: true },
    });

    const projects: WorkflowMigrationProjectSummary[] = [];
    const aggregateUsage = new Map<string, { step: WorkflowStep; taskCount: number }>();
    let totalTasks = 0;
    let autoMigratableTotal = 0;
    let needsMappingTotal = 0;

    for (const assignment of assignments) {
      if (!assignment.project || assignment.project.deletedAt) continue;
      if (assignment.project.workspaceId !== workspaceId) continue;

      const inFlight = await this.tasks.find({
        where: {
          projectId: assignment.projectId,
          workflowVersionId: Not(IsNull()),
          overallStatus: Not(TaskOverallStatus.Done),
        },
      });
      const needMigration = inFlight.filter(t => t.workflowVersionId !== targetVersion!.id);

      let autoCount = 0;
      let mapCount = 0;
      const taskUuids: string[] = [];
      for (const task of needMigration) {
        taskUuids.push(task.uuid);
        const active = task.currentStepId
          ? await this.lifecycle.findOne({
              where: { taskId: task.id, workflowStepId: task.currentStepId },
              relations: { workflowStep: true },
            })
          : null;
        const activeUuid = active?.workflowStep?.uuid ?? null;
        if (!activeUuid || targetStepUuids.has(activeUuid)) {
          autoCount++;
        } else {
          mapCount++;
          const removedStep = active!.workflowStep;
          const existing = aggregateUsage.get(removedStep.uuid);
          if (existing) existing.taskCount += 1;
          else aggregateUsage.set(removedStep.uuid, { step: removedStep, taskCount: 1 });
        }
      }

      if (taskUuids.length === 0) continue;

      projects.push({
        projectUuid: assignment.project.uuid,
        projectName: assignment.project.name,
        taskUuids,
        autoMigratableCount: autoCount,
        needsMappingCount: mapCount,
      });
      totalTasks += taskUuids.length;
      autoMigratableTotal += autoCount;
      needsMappingTotal += mapCount;
    }

    return {
      targetVersionUuid,
      targetSteps,
      removedWithUsage: Array.from(aggregateUsage.values()),
      totalTasks,
      autoMigratableCount: autoMigratableTotal,
      needsMappingCount: needsMappingTotal,
      projects,
    };
  }

  /**
   * Apply a single step mapping to every assigned project, migrating all
   * in-flight tasks that need migration in one shot. The mapping is global
   * because we present a single set of removed steps in the editor.
   */
  async migrateWorkflowTasks(
    workspaceId: number,
    workflowUuid: string,
    targetVersionUuid: string,
    stepMapping?: Record<string, string>,
    onlyProjectUuids?: string[],
  ): Promise<WorkflowMigrationResult> {
    const impact = await this.previewWorkflow(workspaceId, workflowUuid, targetVersionUuid);

    const filter = onlyProjectUuids?.length ? new Set(onlyProjectUuids) : null;
    const projects = filter
      ? impact.projects.filter((p) => filter.has(p.projectUuid))
      : impact.projects;

    let migratedProjects = 0;
    let migratedTasks = 0;
    const failures: WorkflowMigrationFailure[] = [];
    for (const projectSummary of projects) {
      try {
        await this.migrateProjectTasks(
          workspaceId,
          projectSummary.projectUuid,
          targetVersionUuid,
          projectSummary.taskUuids,
          stepMapping,
        );
        migratedProjects += 1;
        migratedTasks += projectSummary.taskUuids.length;
      } catch (err) {
        const message = (err as Error).message ?? 'Unknown error';
        this.logger.warn(
          `Workflow-level migrate failed for project ${projectSummary.projectUuid}: ${message}`,
        );
        failures.push({
          projectUuid: projectSummary.projectUuid,
          projectName: projectSummary.projectName,
          error: message,
        });
      }
    }
    return { migratedProjects, migratedTasks, failures };
  }
}
