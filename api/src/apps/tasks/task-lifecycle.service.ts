import { Injectable, Logger } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import { LifecycleStepStatus, ReviewRoundStatus, TaskOverallStatus, TaskType, ActivityAction } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior, WorkflowTransitionKind } from '@/common/enums/workflow.enums';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowTransition } from '@/data-service/entities/workflow/workflow-transition.entity';
import { WorkflowDependency } from '@/data-service/entities/workflow/workflow-dependency.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ActivityService } from '@/apps/activity/activity.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';

export type LifecycleStepResponse = TaskLifecycleStep & { workflowStepUuid: string };

export interface PreviousAttempt {
  attemptNumber: number;
  steps: LifecycleStepResponse[];
}

export interface GroupedPhase {
  phaseUuid: string;
  phaseName: string;
  phaseColor: string;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  currentAttempt: number;
  totalTimeMinutes: number;
  steps: LifecycleStepResponse[];
  previousAttempts?: PreviousAttempt[];
}

export interface GroupedLifecycle {
  currentPhase: string | null;
  currentPhaseUuid: string | null;
  currentStepUuid: string | null;
  currentDevAttempt: number;
  phases: GroupedPhase[];
}

@Injectable()
export class TaskLifecycleService {
  private readonly logger = new Logger(TaskLifecycleService.name);

  constructor(
    private readonly sync: LifecycleAssigneeSyncService,
    private readonly activityService: ActivityService,
  ) {}

  private async assignSystemWorkflowFallback(
    manager: EntityManager,
    projectId: number,
  ): Promise<WorkflowAssignment | null> {
    const project = await manager.findOne(Project, { where: { id: projectId } });
    if (!project) return null;
    const systemWorkflow = await manager.findOne(Workflow, {
      where: { workspaceId: project.workspaceId, isSystem: true },
    });
    if (!systemWorkflow?.currentVersionId) return null;
    return manager.save(WorkflowAssignment, manager.create(WorkflowAssignment, {
      projectId,
      workflowId: systemWorkflow.id,
      workflowVersionId: systemWorkflow.currentVersionId,
    }));
  }

  async initializeLifecycle(manager: EntityManager, task: Task): Promise<TaskLifecycleStep[]> {
    if (task.type === TaskType.Epic) return [];

    let assignment = await manager.findOne(WorkflowAssignment, { where: { projectId: task.projectId } });
    if (!assignment) {
      assignment = await this.assignSystemWorkflowFallback(manager, task.projectId);
    }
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
    let traversedTransition: WorkflowTransition | null = null;
    if (current) {
      traversedTransition = await manager.findOne(WorkflowTransition, {
        where: { fromStepId: current.workflowStepId, toStepId: target!.workflowStepId },
      });
      if (!traversedTransition) ExceptionUtility.badRequest('No transition from current step to target');
    }

    // Edge-driven bounce: if the traversed transition is kind=Bounce, run the
    // bounce sequence (new attempt + reset rows from target onward to Todo)
    // instead of the regular Active flip. This lets a single step have many
    // outgoing Bounce edges to different targets.
    if (traversedTransition?.kind === WorkflowTransitionKind.Bounce) {
      return this.executeBounce(manager, task, lifecycleRows, target!, current, null, actorId ?? null);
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
      const duration = current.enteredAt
        ? Math.max(1, Math.round((now.getTime() - new Date(current.enteredAt).getTime()) / 60000))
        : 0;
      current.timeSpentMinutes = (current.timeSpentMinutes ?? 0) + duration;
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

    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.LifecycleTransition,
      actorId: actorId ?? null,
      metadata: {
        fromStepUuid: current?.workflowStep.uuid ?? null,
        toStepUuid: target!.workflowStep.uuid,
        fromStepName: current?.workflowStep.name ?? null,
        toStepName: target!.workflowStep.name,
      },
    });

    await this.dispatchBehavior(manager, task, target!, actorId ?? null);

    await this.sync.syncTaskFromSteps(manager, task.id);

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
        await this.activityService.log({
          entityType: 'task',
          entityId: task.id,
          action: ActivityAction.ReviewRequested,
          actorId,
          metadata: { stepUuid: step.uuid, stepName: step.name },
        });
        break;

      case WorkflowStepBehavior.PendingGate: {
        const MAX_GATE_ITERATIONS = 50;
        let currentRow = lifecycleRow;
        let currentStep = step;
        let iterations = 0;

        while (currentStep.behaviorKind === WorkflowStepBehavior.PendingGate) {
          if (iterations++ >= MAX_GATE_ITERATIONS) {
            this.logger.warn(`PendingGate loop exceeded ${MAX_GATE_ITERATIONS} iterations for task ${task.id}`);
            break;
          }

          currentRow.status = LifecycleStepStatus.Done;
          currentRow.completedAt = new Date();
          await manager.save(TaskLifecycleStep, currentRow);

          const outgoing = await manager.find(WorkflowTransition, {
            where: { fromStepId: currentStep.id },
            order: { id: 'ASC' },
          });
          if (outgoing.length === 0) break;

          const forward = outgoing.find(t => t.kind === WorkflowTransitionKind.Forward);
          const chosen = forward ?? outgoing[0];
          if (!forward && outgoing.length > 1) {
            this.logger.warn(
              `PendingGate step "${currentStep.name}" has multiple outgoing edges with no Forward kind; picking first by id`,
            );
          }

          const nextStep = await manager.findOne(WorkflowStep, { where: { id: chosen.toStepId } });
          if (!nextStep) break;

          if (nextStep.behaviorKind !== WorkflowStepBehavior.PendingGate) {
            await this.transitionTo(manager, task, nextStep.uuid, actorId);
            break;
          }

          const allRows = await manager.find(TaskLifecycleStep, {
            where: { taskId: task.id },
            relations: { workflowStep: true },
            order: { position: 'ASC' },
          });
          const nextRow = allRows.find(r => r.workflowStepId === nextStep.id);
          if (!nextRow) break;

          currentRow = nextRow;
          currentStep = nextStep;
        }
        break;
      }

      case WorkflowStepBehavior.Terminal:
        task.overallStatus = TaskOverallStatus.Done;
        await manager.save(Task, task);
        await this.activityService.log({
          entityType: 'task',
          entityId: task.id,
          action: ActivityAction.Deployed,
          actorId,
          metadata: { stepUuid: step.uuid, stepName: step.name },
        });
        break;

      case WorkflowStepBehavior.BounceCheckpoint:
      case WorkflowStepBehavior.Plain:
      case WorkflowStepBehavior.Dwell:
        break;
    }
  }

  /**
   * Core bounce sequence — used by edge-driven bounces (transitionTo across a
   * Bounce edge) and the legacy bounceFrom API. Atomic: increments attempt,
   * snapshots a PhaseAttempt, creates fresh Todo rows for the new attempt
   * spanning [target.position .. end], marks the target Active, logs
   * LifecycleReset.
   */
  private async executeBounce(
    manager: EntityManager,
    task: Task,
    lifecycleRows: TaskLifecycleStep[],
    targetRow: TaskLifecycleStep,
    fromRow: TaskLifecycleStep | null | undefined,
    reason: string | null,
    actorId: number | null,
  ): Promise<Task> {
    const now = new Date();

    if (fromRow) {
      fromRow.status = LifecycleStepStatus.Done;
      fromRow.completedAt = now;
      const duration = fromRow.enteredAt
        ? Math.max(1, Math.round((now.getTime() - new Date(fromRow.enteredAt).getTime()) / 60000))
        : 0;
      fromRow.timeSpentMinutes = (fromRow.timeSpentMinutes ?? 0) + duration;
      await manager.save(TaskLifecycleStep, fromRow);
    }

    task.currentDevAttempt = (task.currentDevAttempt ?? 1) + 1;
    await manager.save(Task, task);

    await manager.save(PhaseAttempt, manager.create(PhaseAttempt, {
      taskId: task.id,
      attemptNumber: task.currentDevAttempt,
      bouncedFromStepId: fromRow?.workflowStepId ?? null,
      bouncedReason: reason ?? null,
      startedAt: now,
    }));

    const newAttemptRows = lifecycleRows
      .filter(r => r.position >= targetRow.position)
      .map(r => manager.create(TaskLifecycleStep, {
        taskId: task.id,
        workflowStepId: r.workflowStepId,
        attemptNumber: task.currentDevAttempt,
        status: r.workflowStepId === targetRow.workflowStepId ? LifecycleStepStatus.Active : LifecycleStepStatus.Todo,
        position: r.position,
        enteredAt: r.workflowStepId === targetRow.workflowStepId ? now : null,
      }));
    await manager.save(TaskLifecycleStep, newAttemptRows);

    task.currentStepId = targetRow.workflowStepId;
    task.currentPhaseId = targetRow.workflowStep.workflowPhaseId;
    await manager.save(Task, task);

    await manager.save(TaskStatusLog, manager.create(TaskStatusLog, {
      taskId: task.id,
      fromWorkflowStepId: fromRow?.workflowStepId ?? null,
      toWorkflowStepId: targetRow.workflowStepId,
      actorId: actorId ?? null,
      changedAt: now,
    }));

    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.LifecycleReset,
      actorId,
      metadata: {
        fromStepUuid: fromRow?.workflowStep.uuid ?? null,
        targetStepUuid: targetRow.workflowStep.uuid,
        attemptNumber: task.currentDevAttempt,
        reason: reason ?? null,
      },
    });

    await this.sync.syncTaskFromSteps(manager, task.id);
    return task;
  }

  /**
   * Legacy entry point — find a Bounce edge from `fromStepUuid` and follow it.
   * Newer callers should prefer marking the edge Bounce and calling transitionTo.
   */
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

    // Find the first Bounce edge out of this step.
    const bounceEdge = await manager.findOne(WorkflowTransition, {
      where: { fromStepId: fromRow!.workflowStepId, kind: WorkflowTransitionKind.Bounce },
    });
    if (!bounceEdge) {
      // Fallback: legacy BounceCheckpoint behavior with config.bounceTargetStepUuid
      const legacyTargetUuid = (fromRow!.workflowStep.config as { bounceTargetStepUuid?: string }).bounceTargetStepUuid;
      if (!legacyTargetUuid) ExceptionUtility.badRequest('No bounce edge from this step');
      const legacyTarget = lifecycleRows.find(r => r.workflowStep.uuid === legacyTargetUuid);
      if (!legacyTarget) ExceptionUtility.badRequest('Bounce target step not found');
      return this.executeBounce(manager, task, lifecycleRows, legacyTarget, fromRow, reason, actorId);
    }
    const targetRow = lifecycleRows.find(r => r.workflowStepId === bounceEdge.toStepId);
    if (!targetRow) ExceptionUtility.badRequest('Bounce target step not found');
    return this.executeBounce(manager, task, lifecycleRows, targetRow, fromRow, reason, actorId);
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

  async getGroupedLifecycle(manager: EntityManager, task: Task): Promise<GroupedLifecycle> {
    const currentAttempt = task.currentDevAttempt ?? 1;

    const allSteps = await manager
      .createQueryBuilder(TaskLifecycleStep, 'ls')
      .leftJoinAndSelect('ls.workflowStep', 'ws')
      .leftJoinAndSelect('ws.workflowPhase', 'wp')
      .where('ls.taskId = :taskId', { taskId: task.id })
      .orderBy('ls.position', 'ASC')
      .getMany();

    const phaseAttempts = await manager.find(PhaseAttempt, {
      where: { taskId: task.id },
      order: { attemptNumber: 'ASC' },
    });

    const decorate = (s: TaskLifecycleStep): LifecycleStepResponse =>
      Object.assign(s, { workflowStepUuid: s.workflowStep?.uuid ?? '' });

    const currentSteps = allSteps.filter(s => s.attemptNumber === currentAttempt).map(decorate);
    const previousSteps = allSteps.filter(s => s.attemptNumber < currentAttempt).map(decorate);

    const phaseMap = new Map<number, GroupedPhase>();

    for (const s of currentSteps) {
      const ws = s.workflowStep;
      const wp: WorkflowPhase = ws.workflowPhase;
      if (!wp) continue;

      if (!phaseMap.has(wp.id)) {
        phaseMap.set(wp.id, {
          phaseUuid: wp.uuid,
          phaseName: wp.name,
          phaseColor: wp.color,
          status: 'PENDING',
          currentAttempt,
          totalTimeMinutes: 0,
          steps: [],
          previousAttempts: [],
        });
      }

      const phase = phaseMap.get(wp.id)!;
      phase.steps.push(s);
      phase.totalTimeMinutes += s.timeSpentMinutes ?? 0;
    }

    for (const phase of phaseMap.values()) {
      const steps = phase.steps;
      const allDone = steps.every(s => s.status === LifecycleStepStatus.Done || s.status === LifecycleStepStatus.Skipped);
      const anyActive = steps.some(s => s.status === LifecycleStepStatus.Active);
      phase.status = allDone ? 'COMPLETED' : anyActive ? 'ACTIVE' : 'PENDING';
    }

    const prevByPhase = new Map<number, Map<number, LifecycleStepResponse[]>>();
    for (const s of previousSteps) {
      const wp: WorkflowPhase = s.workflowStep?.workflowPhase;
      if (!wp) continue;
      if (!prevByPhase.has(wp.id)) prevByPhase.set(wp.id, new Map());
      const byAttempt = prevByPhase.get(wp.id)!;
      if (!byAttempt.has(s.attemptNumber)) byAttempt.set(s.attemptNumber, []);
      byAttempt.get(s.attemptNumber)!.push(s);
    }

    for (const [phaseId, phase] of phaseMap) {
      const byAttempt = prevByPhase.get(phaseId);
      if (!byAttempt) continue;
      phase.previousAttempts = Array.from(byAttempt.entries())
        .sort(([a], [b]) => a - b)
        .map(([attemptNumber, steps]) => ({ attemptNumber, steps }));
    }

    const activeStep = currentSteps.find(s => s.status === LifecycleStepStatus.Active);
    const currentPhaseEntry = activeStep
      ? phaseMap.get(activeStep.workflowStep?.workflowPhaseId)
      : null;

    return {
      currentPhase: currentPhaseEntry?.phaseName ?? null,
      currentPhaseUuid: currentPhaseEntry?.phaseUuid ?? null,
      currentStepUuid: activeStep?.workflowStep?.uuid ?? null,
      currentDevAttempt: currentAttempt,
      phases: Array.from(phaseMap.values()),
    };
  }

  /**
   * Resolves task FK ids to UUIDs the frontend needs:
   * `workflowVersionUuid` (loads the workflow tree), and the active
   * step/phase UUIDs (used by the lifecycle UI to highlight current).
   */
  async resolveTaskWorkflowUuids(
    manager: EntityManager,
    task: Task,
  ): Promise<{
    workflowVersionUuid: string | null;
    currentPhaseUuid: string | null;
    currentStepUuid: string | null;
  }> {
    const out = {
      workflowVersionUuid: null as string | null,
      currentPhaseUuid: null as string | null,
      currentStepUuid: null as string | null,
    };
    if (task.workflowVersionId) {
      const wv = await manager.findOne(WorkflowVersion, { where: { id: task.workflowVersionId } });
      out.workflowVersionUuid = wv?.uuid ?? null;
    }
    if (task.currentPhaseId) {
      const wp = await manager.findOne(WorkflowPhase, { where: { id: task.currentPhaseId } });
      out.currentPhaseUuid = wp?.uuid ?? null;
    }
    if (task.currentStepId) {
      const ws = await manager.findOne(WorkflowStep, { where: { id: task.currentStepId } });
      out.currentStepUuid = ws?.uuid ?? null;
    }
    return out;
  }

  async computeCurrentStep(
    manager: EntityManager,
    taskId: number,
  ): Promise<{ workflowStepId: number; stepUuid: string; stepName: string; phaseName: string } | null> {
    const steps = await manager
      .createQueryBuilder(TaskLifecycleStep, 's')
      .leftJoinAndSelect('s.workflowStep', 'ws')
      .leftJoinAndSelect('ws.workflowPhase', 'wp')
      .where('s.taskId = :taskId', { taskId })
      .orderBy('s.position', 'ASC')
      .getMany();

    if (steps.length === 0) return null;
    const active = steps.find(s => s.status === LifecycleStepStatus.Active);
    if (!active) return null;

    return {
      workflowStepId: active.workflowStepId,
      stepUuid: active.workflowStep.uuid,
      stepName: active.workflowStep.name,
      phaseName: active.workflowStep.workflowPhase?.name ?? '',
    };
  }

  async computeCurrentStepsBulk(
    manager: EntityManager,
    taskIds: number[],
  ): Promise<Map<number, { workflowStepId: number; stepUuid: string; stepName: string; phaseName: string } | null>> {
    const result = new Map<number, { workflowStepId: number; stepUuid: string; stepName: string; phaseName: string } | null>();
    if (taskIds.length === 0) return result;

    const steps = await manager
      .createQueryBuilder(TaskLifecycleStep, 's')
      .leftJoinAndSelect('s.workflowStep', 'ws')
      .leftJoinAndSelect('ws.workflowPhase', 'wp')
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
      if (!active) { result.set(taskId, null); continue; }
      result.set(taskId, {
        workflowStepId: active.workflowStepId,
        stepUuid: active.workflowStep.uuid,
        stepName: active.workflowStep.name,
        phaseName: active.workflowStep.workflowPhase?.name ?? '',
      });
    }

    return result;
  }

  async markDeployed(
    manager: EntityManager,
    task: Task,
    input: { version: string; deployedAt: Date | string },
    actorId?: number | null,
  ): Promise<Task> {
    task.deployedVersion = input.version;
    task.deployedAt = input.deployedAt instanceof Date ? input.deployedAt : new Date(input.deployedAt);
    await manager.save(Task, task);

    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.Deployed,
      actorId: actorId ?? null,
      newValue: input.version,
    });

    const terminalStep = await manager.findOne(WorkflowStep, {
      where: { workflowVersionId: task.workflowVersionId!, behaviorKind: WorkflowStepBehavior.Terminal },
    });
    if (terminalStep) {
      await this.transitionTo(manager, task, terminalStep.uuid, actorId);
    }

    return task;
  }

  async setReviewRoundCount(
    manager: EntityManager,
    task: Task,
    targetCount: number,
    actorId?: number | null,
  ): Promise<{ previousCount: number; newCount: number }> {
    const activeRow = await manager.findOne(TaskLifecycleStep, {
      where: { taskId: task.id, status: LifecycleStepStatus.Active },
      relations: { workflowStep: true },
    });

    if (!activeRow || activeRow.workflowStep.behaviorKind !== WorkflowStepBehavior.Review) {
      ExceptionUtility.badRequest('Task is not currently in a Review step');
    }

    const existingRounds = await manager.find(ReviewRound, {
      where: { taskLifecycleStepId: activeRow!.id },
      order: { roundNumber: 'DESC' },
    });

    const previousCount = existingRounds.length;

    if (targetCount > previousCount) {
      const newRounds = [];
      for (let i = previousCount + 1; i <= targetCount; i++) {
        newRounds.push(manager.create(ReviewRound, {
          taskLifecycleStepId: activeRow!.id,
          roundNumber: i,
          status: ReviewRoundStatus.Pending,
          startedAt: new Date(),
        }));
      }
      await manager.save(ReviewRound, newRounds);
    }

    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.Updated,
      actorId: actorId ?? null,
      oldValue: String(previousCount),
      newValue: String(targetCount),
    });

    return { previousCount, newCount: targetCount };
  }

  async setCurrentDevAttempt(
    manager: EntityManager,
    task: Task,
    targetAttempt: number,
    actorId?: number | null,
  ): Promise<{ previousAttempt: number; newAttempt: number }> {
    const previousAttempt = task.currentDevAttempt ?? 1;
    task.currentDevAttempt = targetAttempt;
    await manager.save(Task, task);

    await this.activityService.log({
      entityType: 'task',
      entityId: task.id,
      action: ActivityAction.Updated,
      actorId: actorId ?? null,
      oldValue: String(previousAttempt),
      newValue: String(targetAttempt),
    });

    return { previousAttempt, newAttempt: targetAttempt };
  }

  async bounceFromDemo(
    manager: EntityManager,
    task: Task,
    feedback: string | null,
    actorId?: number | null,
  ): Promise<Task> {
    const lifecycleRows = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });

    const bounceRow = lifecycleRows.find(
      r => r.workflowStep.behaviorKind === WorkflowStepBehavior.BounceCheckpoint,
    );
    if (!bounceRow) ExceptionUtility.badRequest('No BounceCheckpoint step found in this task lifecycle');

    return this.bounceFrom(manager, task, bounceRow.workflowStep.uuid, feedback, actorId ?? null);
  }
}
