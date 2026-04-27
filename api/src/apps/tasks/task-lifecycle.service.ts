import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import { LifecycleStepStatus, ReviewRoundStatus, TaskOverallStatus, TaskType } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowTransition } from '@/data-service/entities/workflow/workflow-transition.entity';
import { WorkflowDependency } from '@/data-service/entities/workflow/workflow-dependency.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';

@Injectable()
export class TaskLifecycleService {
  constructor(private readonly sync: LifecycleAssigneeSyncService) {}

  async initializeLifecycle(manager: EntityManager, task: Task): Promise<TaskLifecycleStep[]> {
    if (task.type === TaskType.Epic) return [];

    const assignment = await manager.findOne(WorkflowAssignment, { where: { projectId: task.projectId } });
    if (!assignment) ExceptionUtility.badRequest('Project has no workflow assigned');

    const steps = await manager.find(WorkflowStep, {
      where: { workflowVersionId: assignment!.workflowVersionId },
      order: { position: 'ASC' },
    });
    if (steps.length === 0) ExceptionUtility.badRequest('Assigned workflow has no steps');

    const lifecycleRows = steps.map((s, idx) => manager.create(TaskLifecycleStep, {
      taskId: task.id,
      workflowStepId: s.id,
      attemptNumber: 1,
      status: LifecycleStepStatus.Todo,
      position: idx,
    }));
    const saved = await manager.save(TaskLifecycleStep, lifecycleRows);

    const transitions = await manager.find(WorkflowTransition, {
      where: { workflowVersionId: assignment!.workflowVersionId },
    });
    const targetIds = new Set(transitions.map(t => t.toStepId));
    const startStep = steps.find(s => !targetIds.has(s.id)) ?? steps[0];
    const startRow = saved.find(r => r.workflowStepId === startStep.id)!;
    startRow.status = LifecycleStepStatus.Active;
    startRow.enteredAt = new Date();
    await manager.save(TaskLifecycleStep, startRow);

    task.workflowVersionId = assignment!.workflowVersionId;
    task.currentStepId = startStep.id;
    task.currentPhaseId = startStep.workflowPhaseId;
    task.currentDevAttempt = 1;
    await manager.save(Task, task);

    return saved;
  }

  async transitionTo(
    manager: EntityManager,
    task: Task,
    toStepUuid: string,
    actorId?: number | null,
  ): Promise<Task> {
    const lifecycleRows = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    const target = lifecycleRows.find(r => r.workflowStep.uuid === toStepUuid);
    if (!target) ExceptionUtility.badRequest('Target step not found in this task');

    const current = lifecycleRows.find(r => r.status === LifecycleStepStatus.Active);
    if (current) {
      const transition = await manager.findOne(WorkflowTransition, {
        where: { fromStepId: current.workflowStepId, toStepId: target!.workflowStepId },
      });
      if (!transition) ExceptionUtility.badRequest('No transition from current step to target');
    }

    const blockers = await manager.find(WorkflowDependency, {
      where: { blockedStepId: target!.workflowStepId },
    });
    for (const b of blockers) {
      const blockerRow = lifecycleRows.find(r => r.workflowStepId === b.blockerStepId);
      if (blockerRow && blockerRow.status !== LifecycleStepStatus.Done) {
        ExceptionUtility.badRequest(
          `Step "${target!.workflowStep.name}" is blocked by an unfinished prerequisite`,
        );
      }
    }

    const now = new Date();
    if (current) {
      current.status = LifecycleStepStatus.Done;
      current.completedAt = now;
      await manager.save(TaskLifecycleStep, current);
    }

    target!.status = LifecycleStepStatus.Active;
    target!.enteredAt = now;
    await manager.save(TaskLifecycleStep, target!);

    task.currentStepId = target!.workflowStepId;
    task.currentPhaseId = target!.workflowStep.workflowPhaseId;
    await manager.save(Task, task);

    await manager.save(TaskStatusLog, manager.create(TaskStatusLog, {
      taskId: task.id,
      fromWorkflowStepId: current?.workflowStepId ?? null,
      toWorkflowStepId: target!.workflowStepId,
      actorId: actorId ?? null,
      changedAt: now,
    }));

    await this.dispatchBehavior(manager, task, target!, actorId ?? null);

    return task;
  }

  private async dispatchBehavior(
    manager: EntityManager,
    task: Task,
    lifecycleRow: TaskLifecycleStep,
    actorId: number | null,
  ): Promise<void> {
    const step = lifecycleRow.workflowStep;
    switch (step.behaviorKind) {
      case WorkflowStepBehavior.Review:
        await manager.save(ReviewRound, manager.create(ReviewRound, {
          taskLifecycleStepId: lifecycleRow.id,
          roundNumber: 1,
          status: ReviewRoundStatus.Pending,
          startedAt: new Date(),
        }));
        break;

      case WorkflowStepBehavior.PendingGate: {
        lifecycleRow.status = LifecycleStepStatus.Done;
        lifecycleRow.completedAt = new Date();
        await manager.save(TaskLifecycleStep, lifecycleRow);
        const next = await manager.findOne(WorkflowTransition, {
          where: { fromStepId: step.id },
        });
        if (next) {
          const nextStep = await manager.findOne(WorkflowStep, { where: { id: next.toStepId } });
          if (nextStep) await this.transitionTo(manager, task, nextStep.uuid, actorId);
        }
        break;
      }

      case WorkflowStepBehavior.Terminal:
        task.overallStatus = TaskOverallStatus.Done;
        await manager.save(Task, task);
        break;

      case WorkflowStepBehavior.BounceCheckpoint:
      case WorkflowStepBehavior.Plain:
        break;
    }
  }

  async bounceFrom(
    manager: EntityManager,
    task: Task,
    fromStepUuid: string,
    reason: string | null,
    actorId: number | null,
  ): Promise<Task> {
    const lifecycleRows = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    const fromRow = lifecycleRows.find(r => r.workflowStep.uuid === fromStepUuid);
    if (!fromRow) ExceptionUtility.badRequest('Bounce source step not found');
    if (fromRow!.workflowStep.behaviorKind !== WorkflowStepBehavior.BounceCheckpoint) {
      ExceptionUtility.badRequest('Step is not a BounceCheckpoint');
    }
    const targetUuid = (fromRow!.workflowStep.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid;
    if (!targetUuid) ExceptionUtility.badRequest('Bounce target not configured');
    const targetRow = lifecycleRows.find(r => r.workflowStep.uuid === targetUuid);
    if (!targetRow) ExceptionUtility.badRequest('Bounce target step not found');

    task.currentDevAttempt = (task.currentDevAttempt ?? 1) + 1;
    await manager.save(Task, task);

    await manager.save(PhaseAttempt, manager.create(PhaseAttempt, {
      taskId: task.id,
      attemptNumber: task.currentDevAttempt,
      bouncedFromStepId: fromRow!.workflowStepId,
      bouncedReason: reason ?? null,
      startedAt: new Date(),
    }));

    for (const row of lifecycleRows) {
      if (row.position >= targetRow!.position) {
        row.status = LifecycleStepStatus.Todo;
        row.enteredAt = null;
        row.completedAt = null;
      }
    }
    await manager.save(TaskLifecycleStep, lifecycleRows);

    return this.transitionTo(manager, task, targetRow!.workflowStep.uuid, actorId);
  }

  async recomputeTaskEstimate(manager: EntityManager, taskId: number): Promise<void> {
    const rows = await manager.find(TaskLifecycleStep, { where: { taskId } });
    const total = rows.reduce((sum, r) => sum + (r.estimatedMinutes ?? 0), 0);
    await manager.update(Task, taskId, { estimatedTotalMinutes: total });
  }

  async recomputeOverallStatus(manager: EntityManager, task: Task): Promise<Task> {
    if (task.overallStatus === TaskOverallStatus.Cancelled) return task;
    if (task.type === TaskType.Epic) {
      const children = await manager.find(Task, { where: { parentTaskId: task.id } });
      if (children.length === 0) {
        task.overallStatus = TaskOverallStatus.Todo;
      } else {
        const allDone = children.every((c) => c.overallStatus === TaskOverallStatus.Done);
        const anyActive = children.some(
          (c) => c.overallStatus === TaskOverallStatus.Active || c.overallStatus === TaskOverallStatus.Done,
        );
        task.overallStatus = allDone ? TaskOverallStatus.Done : anyActive ? TaskOverallStatus.Active : TaskOverallStatus.Todo;
      }
      return manager.save(Task, task);
    }

    if (task.currentStepId) {
      task.overallStatus = TaskOverallStatus.Active;
    } else {
      task.overallStatus = TaskOverallStatus.Todo;
    }
    return manager.save(Task, task);
  }

  // TODO(workflow-engine): rewrite — returns minimal stub until tasks.service is fully migrated
  async getGroupedLifecycle(manager: EntityManager, taskId: number): Promise<unknown> {
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    return { steps };
  }

  // TODO(workflow-engine): rewrite — returns minimal stub until tasks.service is fully migrated
  async computeCurrentStep(
    manager: EntityManager,
    taskId: number,
  ): Promise<{ workflowStepId: number; stepUuid: string } | null> {
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    if (steps.length === 0) return null;
    const active = steps.find(s => s.status === LifecycleStepStatus.Active);
    const pick = active ?? [...steps].reverse().find(s => s.status === LifecycleStepStatus.Done) ?? steps[0];
    return { workflowStepId: pick.workflowStepId, stepUuid: pick.workflowStep.uuid };
  }

  // TODO(workflow-engine): rewrite — returns minimal stub until tasks.service is fully migrated
  async computeCurrentStepsBulk(
    manager: EntityManager,
    taskIds: number[],
  ): Promise<Map<number, { workflowStepId: number; stepUuid: string } | null>> {
    const result = new Map<number, { workflowStepId: number; stepUuid: string } | null>();
    if (taskIds.length === 0) return result;
    const steps = await manager
      .createQueryBuilder(TaskLifecycleStep, 's')
      .leftJoinAndSelect('s.workflowStep', 'ws')
      .where('s.taskId IN (:...taskIds)', { taskIds })
      .orderBy('s.taskId', 'ASC')
      .addOrderBy('s.position', 'ASC')
      .getMany();
    const byTask = new Map<number, TaskLifecycleStep[]>();
    for (const s of steps) {
      if (!byTask.has(s.taskId)) byTask.set(s.taskId, []);
      byTask.get(s.taskId)!.push(s);
    }
    for (const taskId of taskIds) {
      const rows = byTask.get(taskId) ?? [];
      if (rows.length === 0) { result.set(taskId, null); continue; }
      const active = rows.find(s => s.status === LifecycleStepStatus.Active);
      const pick = active ?? [...rows].reverse().find(s => s.status === LifecycleStepStatus.Done) ?? rows[0];
      result.set(taskId, { workflowStepId: pick.workflowStepId, stepUuid: pick.workflowStep.uuid });
    }
    return result;
  }

  // TODO(workflow-engine): rewrite — stub to preserve tasks.service compilation
  async markDeployed(
    _manager: EntityManager,
    _task: Task,
    _input: { version: string; deployedAt: Date | string },
    _actorId?: number | null,
  ): Promise<Task> {
    ExceptionUtility.badRequest('markDeployed not yet implemented in workflow engine');
    return _task;
  }

  // TODO(workflow-engine): rewrite — stub to preserve tasks.service compilation
  async setReviewRoundCount(
    _manager: EntityManager,
    _task: Task,
    _targetCount: number,
    _actorId?: number | null,
  ): Promise<{ previousCount: number; newCount: number }> {
    ExceptionUtility.badRequest('setReviewRoundCount not yet implemented in workflow engine');
    return { previousCount: 0, newCount: 0 };
  }

  // TODO(workflow-engine): rewrite — stub to preserve tasks.service compilation
  async setCurrentDevAttempt(
    _manager: EntityManager,
    _task: Task,
    _targetAttempt: number,
    _actorId?: number | null,
  ): Promise<{ previousAttempt: number; newAttempt: number }> {
    ExceptionUtility.badRequest('setCurrentDevAttempt not yet implemented in workflow engine');
    return { previousAttempt: 0, newAttempt: 0 };
  }

  // TODO(workflow-engine): rewrite — stub to preserve tasks.service compilation
  async bounceFromDemo(
    _manager: EntityManager,
    _task: Task,
    _feedback: string | null,
    _actorId?: number | null,
  ): Promise<Task> {
    ExceptionUtility.badRequest('bounceFromDemo not yet implemented; use bounceFrom with a BounceCheckpoint step UUID');
    return _task;
  }
}
