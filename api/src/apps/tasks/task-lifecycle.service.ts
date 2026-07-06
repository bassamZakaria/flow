import { Injectable, Logger } from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import { LifecycleStepStatus, TaskOverallStatus, TaskType, ActivityAction } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowConnection } from '@/data-service/entities/workflow/workflow-connection.entity';
import { WorkflowPhase } from '@/data-service/entities/workflow/workflow-phase.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ActivityService } from '@/apps/activity/activity.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';

export type LifecycleStepResponse = TaskLifecycleStep & {
  workflowStepUuid: string;
  workflowStepName: string;
  assignees: User[];
};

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
  cycleCount: number;
  phases: GroupedPhase[];
}

/**
 * Picks the row that the task is currently sitting on. After a transition the
 * row's status is `Todo` (waiting for the user to press Start) and after
 * `startStep` it becomes `Active`. Either way, the row is the one whose
 * `workflowStepId` matches `task.currentStepId`. Falls back to any Active row
 * for legacy tasks with a stale `currentStepId`.
 */
function pickCurrentRow(
  rows: TaskLifecycleStep[],
  currentStepId: number | null,
): TaskLifecycleStep | null {
  if (currentStepId != null) {
    const byCurrent = rows.find(r => r.workflowStepId === currentStepId);
    if (byCurrent) return byCurrent;
  }
  return rows.find(r => r.status === LifecycleStepStatus.Active) ?? null;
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

  private async computeReachableStepIds(
    manager: EntityManager,
    versionId: number,
    currentStepId: number,
  ): Promise<Set<number>> {
    const reachable = new Set<number>();

    // Implicit next by global order.
    const [phases, steps] = await Promise.all([
      manager.find(WorkflowPhase, { where: { workflowVersionId: versionId }, order: { position: 'ASC' } }),
      manager.find(WorkflowStep, { where: { workflowVersionId: versionId }, order: { position: 'ASC' } }),
    ]);
    const phaseOrderById = new Map(phases.map((p, idx) => [p.id, idx]));
    const ordered = [...steps].sort((a, b) => {
      const pa = phaseOrderById.get(a.workflowPhaseId) ?? 0;
      const pb = phaseOrderById.get(b.workflowPhaseId) ?? 0;
      if (pa !== pb) return pa - pb;
      return a.position - b.position;
    });
    const idx = ordered.findIndex(s => s.id === currentStepId);
    if (idx >= 0 && idx < ordered.length - 1) {
      reachable.add(ordered[idx + 1].id);
    }

    // Explicit outgoing connections.
    const outgoing = await manager.find(WorkflowConnection, {
      where: { workflowVersionId: versionId, fromStepId: currentStepId },
    });
    for (const c of outgoing) reachable.add(c.toStepId);

    return reachable;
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

    // First step in global order = phase.position ASC, then step.position ASC.
    // Load phases to honor phase ordering.
    const phases = await manager.find(WorkflowPhase, {
      where: { workflowVersionId: assignment!.workflowVersionId },
      order: { position: 'ASC' },
    });
    const phaseOrderById = new Map(phases.map((p, idx) => [p.id, idx]));
    const orderedSteps = [...steps].sort((a, b) => {
      const pa = phaseOrderById.get(a.workflowPhaseId) ?? 0;
      const pb = phaseOrderById.get(b.workflowPhaseId) ?? 0;
      if (pa !== pb) return pa - pb;
      return a.position - b.position;
    });
    const startStep = orderedSteps[0];
    const startRow = saved.find(r => r.workflowStepId === startStep.id)!;
    // Land in Todo — user must explicitly start the step to mark it Active.
    startRow.status = LifecycleStepStatus.Todo;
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
    opts: { override?: boolean } = {},
  ): Promise<Task> {
    const lifecycleRows = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });
    const target = lifecycleRows.find(r => r.workflowStep.uuid === toStepUuid);
    if (!target) ExceptionUtility.badRequest('Target step not found in this task');

    // The "current" step is whichever row sits at task.currentStepId — its
    // status may be Active (started) or Todo (transitioned-to but not started).
    const current =
      lifecycleRows.find(r => r.status === LifecycleStepStatus.Active) ??
      (task.currentStepId
        ? lifecycleRows.find(r => r.workflowStepId === task.currentStepId) ?? null
        : null);

    // Look up the workflow's enforceConnections flag.
    const version = await manager.findOne(WorkflowVersion, { where: { id: task.workflowVersionId! } });
    if (!version) ExceptionUtility.badRequest('Task has no workflow version');
    const workflow = await manager.findOne(Workflow, { where: { id: version!.workflowId } });
    if (!workflow) ExceptionUtility.badRequest('Workflow not found');

    // Enforcement gate.
    if (workflow.enforceConnections && current) {
      const reachable = await this.computeReachableStepIds(
        manager,
        task.workflowVersionId!,
        current.workflowStepId,
      );
      if (!reachable.has(target!.workflowStepId)) {
        if (!opts.override) {
          ExceptionUtility.forbidden(
            `Step "${target!.workflowStep.name}" is not reachable from the current step. Add a connection or use admin override.`,
          );
        }
      }
    }

    const now = new Date();
    if (current) {
      // Only accrue time-spent when the user actually started work (Active);
      // a Todo row was transitioned-to but never started.
      const wasActive = current.status === LifecycleStepStatus.Active;
      current.status = LifecycleStepStatus.Done;
      current.completedAt = now;
      if (wasActive) {
        const duration = current.enteredAt
          ? Math.max(1, Math.round((now.getTime() - new Date(current.enteredAt).getTime()) / 60000))
          : 0;
        current.timeSpentMinutes = (current.timeSpentMinutes ?? 0) + duration;
      }
      await manager.save(TaskLifecycleStep, current);
    }

    // Detect backward (loop-back) move using lifecycleRows position order — if the
    // target row is earlier than the current row, reset the target row so it
    // looks fresh on this re-entry.
    const isLoopBack =
      !!current && target!.position <= current.position;

    // Land in Todo — user must explicitly start the step to mark it Active.
    target!.status = LifecycleStepStatus.Todo;
    target!.enteredAt = now;
    if (isLoopBack) {
      target!.completedAt = null;
      target!.attemptNumber = (target!.attemptNumber ?? 1) + 1;
    }
    await manager.save(TaskLifecycleStep, target!);

    task.currentStepId = target!.workflowStepId;
    task.currentPhaseId = target!.workflowStep.workflowPhaseId;
    if (isLoopBack) {
      task.cycleCount = (task.cycleCount ?? 0) + 1;
    }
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
      projectId: task.projectId,
      action: opts.override ? ActivityAction.LifecycleTransitionOverride : ActivityAction.LifecycleTransition,
      actorId: actorId ?? null,
      metadata: {
        fromStepUuid: current?.workflowStep.uuid ?? null,
        toStepUuid: target!.workflowStep.uuid,
        fromStepName: current?.workflowStep.name ?? null,
        toStepName: target!.workflowStep.name,
        override: opts.override === true,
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
      case WorkflowStepBehavior.Gate: {
        const MAX_GATE_ITERATIONS = 50;
        let currentRow = lifecycleRow;
        let currentStep = step;
        let iterations = 0;

        while (currentStep.behaviorKind === WorkflowStepBehavior.Gate) {
          if (iterations++ >= MAX_GATE_ITERATIONS) {
            this.logger.warn(`Gate loop exceeded ${MAX_GATE_ITERATIONS} iterations for task ${task.id}`);
            break;
          }

          // Auto-progress only through gates that are pure pass-throughs:
          // no explicit outgoing AND no explicit incoming connections. Any
          // wired-up gate is a decision point — pause and let the user pick.
          const [outgoing, incoming] = await Promise.all([
            manager.find(WorkflowConnection, {
              where: { workflowVersionId: currentStep.workflowVersionId, fromStepId: currentStep.id },
            }),
            manager.find(WorkflowConnection, {
              where: { workflowVersionId: currentStep.workflowVersionId, toStepId: currentStep.id },
            }),
          ]);
          if (outgoing.length > 0 || incoming.length > 0) break;

          currentRow.status = LifecycleStepStatus.Done;
          currentRow.completedAt = new Date();
          await manager.save(TaskLifecycleStep, currentRow);

          // Pick implicit-next by global order (phase.position, step.position).
          const phases = await manager.find(WorkflowPhase, {
            where: { workflowVersionId: currentStep.workflowVersionId },
            order: { position: 'ASC' },
          });
          const allSteps = await manager.find(WorkflowStep, {
            where: { workflowVersionId: currentStep.workflowVersionId },
            order: { position: 'ASC' },
          });
          const phaseOrderById = new Map(phases.map((p, idx) => [p.id, idx]));
          const ordered = [...allSteps].sort((a, b) => {
            const pa = phaseOrderById.get(a.workflowPhaseId) ?? 0;
            const pb = phaseOrderById.get(b.workflowPhaseId) ?? 0;
            if (pa !== pb) return pa - pb;
            return a.position - b.position;
          });
          const idx = ordered.findIndex(s => s.id === currentStep.id);
          if (idx < 0 || idx >= ordered.length - 1) break;
          const nextStep = ordered[idx + 1];

          if (nextStep.behaviorKind !== WorkflowStepBehavior.Gate) {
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
        // Terminal = deployed/complete; the step itself is done — no Todo→Active stage.
        lifecycleRow.status = LifecycleStepStatus.Done;
        lifecycleRow.completedAt = new Date();
        await manager.save(TaskLifecycleStep, lifecycleRow);
        task.overallStatus = TaskOverallStatus.Done;
        await manager.save(Task, task);
        await this.activityService.log({
          entityType: 'task',
          entityId: task.id,
          projectId: task.projectId,
          action: ActivityAction.Deployed,
          actorId,
          metadata: { stepUuid: step.uuid, stepName: step.name },
        });
        break;

      case WorkflowStepBehavior.Plain:
        break;
    }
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

    // Batch-load every distinct user referenced by any step's assignee list,
    // then decorate each step with its resolved User[] so the frontend can
    // render avatars without a roundtrip.
    const distinctAssigneeIds = Array.from(
      new Set(
        allSteps
          .flatMap((s) => s.assigneeIds ?? [])
          .map((id) => Number(id))
          .filter(Number.isFinite),
      ),
    );
    const userById = new Map<number, User>();
    if (distinctAssigneeIds.length) {
      const users = await manager.find(User, { where: { id: In(distinctAssigneeIds) } });
      for (const u of users) userById.set(u.id, u);
    }
    const resolveAssignees = (s: TaskLifecycleStep): User[] =>
      (s.assigneeIds ?? [])
        .map((id) => userById.get(Number(id)))
        .filter((u): u is User => !!u);

    const decorate = (s: TaskLifecycleStep): LifecycleStepResponse =>
      Object.assign(s, {
        workflowStepUuid: s.workflowStep?.uuid ?? '',
        workflowStepName: s.workflowStep?.name ?? '',
        assignees: resolveAssignees(s),
      });

    const currentSteps = allSteps.map(decorate);
    const previousSteps: LifecycleStepResponse[] = [];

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

    // The "current" step is whichever row sits at task.currentStepId; its
    // status may be Active (started) or Todo (transitioned-to but not started).
    const currentRow =
      currentSteps.find(s => s.status === LifecycleStepStatus.Active) ??
      (task.currentStepId
        ? currentSteps.find(s => s.workflowStepId === task.currentStepId) ?? null
        : null);
    const currentPhasePosition = currentRow?.workflowStep?.workflowPhase?.position ?? null;
    const currentPhaseId = currentRow?.workflowStep?.workflowPhaseId ?? null;

    for (const phase of phaseMap.values()) {
      const steps = phase.steps;
      const allDone = steps.every(s => s.status === LifecycleStepStatus.Done || s.status === LifecycleStepStatus.Skipped);
      const isCurrent = currentPhaseId !== null && steps.some(s => s.workflowStep?.workflowPhaseId === currentPhaseId);
      const phasePosition = steps[0]?.workflowStep?.workflowPhase?.position ?? 0;

      if (isCurrent) {
        phase.status = 'ACTIVE';
      } else if (currentPhasePosition != null && phasePosition > currentPhasePosition) {
        // After a loop-back, downstream phases keep the Done step statuses
        // from the previous attempt, but they have not been re-completed in
        // the current attempt — treat them as pending until the current step
        // progresses back to them.
        phase.status = 'PENDING';
      } else {
        phase.status = allDone ? 'COMPLETED' : 'PENDING';
      }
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

    const currentPhaseEntry = currentRow
      ? phaseMap.get(currentRow.workflowStep?.workflowPhaseId)
      : null;

    return {
      currentPhase: currentPhaseEntry?.phaseName ?? null,
      currentPhaseUuid: currentPhaseEntry?.phaseUuid ?? null,
      currentStepUuid: currentRow?.workflowStep?.uuid ?? null,
      currentDevAttempt: currentAttempt,
      cycleCount: task.cycleCount ?? 0,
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
    const task = await manager.findOne(Task, { where: { id: taskId } });
    const current = pickCurrentRow(steps, task?.currentStepId ?? null);
    if (!current) return null;

    return {
      workflowStepId: current.workflowStepId,
      stepUuid: current.workflowStep.uuid,
      stepName: current.workflowStep.name,
      phaseName: current.workflowStep.workflowPhase?.name ?? '',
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

    const tasks = await manager.find(Task, { where: { id: In(taskIds) } });
    const currentStepIdByTask = new Map(tasks.map(t => [t.id, t.currentStepId ?? null]));

    for (const taskId of taskIds) {
      const rows = byTask.get(taskId) ?? [];
      if (rows.length === 0) { result.set(taskId, null); continue; }
      const current = pickCurrentRow(rows, currentStepIdByTask.get(taskId) ?? null);
      if (!current) { result.set(taskId, null); continue; }
      result.set(taskId, {
        workflowStepId: current.workflowStepId,
        stepUuid: current.workflowStep.uuid,
        stepName: current.workflowStep.name,
        phaseName: current.workflowStep.workflowPhase?.name ?? '',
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
      projectId: task.projectId,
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

  /**
   * Marks a Todo lifecycle step as Active, signalling the user has started
   * working on it. No-op if the step is already Active. Errors otherwise —
   * Done/Skipped steps must be re-entered via `transitionTo` first.
   */
  async startStep(
    manager: EntityManager,
    stepUuid: string,
    actorId?: number | null,
  ): Promise<TaskLifecycleStep> {
    const step = await manager.findOne(TaskLifecycleStep, {
      where: { uuid: stepUuid },
      relations: { workflowStep: true },
    });
    if (!step) ExceptionUtility.notFound('TaskLifecycleStep', stepUuid);

    const task = await manager.findOne(Task, { where: { id: step!.taskId } });
    if (!task) ExceptionUtility.notFound('Task', String(step!.taskId));

    if (task!.currentStepId !== step!.workflowStepId) {
      ExceptionUtility.badRequest('Only the current step can be started');
    }

    if (step!.status === LifecycleStepStatus.Active) return step!;
    if (step!.status !== LifecycleStepStatus.Todo) {
      ExceptionUtility.badRequest(
        `Step "${step!.workflowStep.name}" cannot be started from status ${step!.status}`,
      );
    }

    step!.status = LifecycleStepStatus.Active;
    // Refresh enteredAt so the timer for "time spent on this step" begins now.
    step!.enteredAt = new Date();
    const saved = await manager.save(TaskLifecycleStep, step!);

    await this.activityService.log({
      entityType: 'task_lifecycle_step',
      entityId: saved.id,
      projectId: task!.projectId,
      action: ActivityAction.Updated,
      actorId: actorId ?? null,
      oldValue: { status: LifecycleStepStatus.Todo },
      newValue: { status: LifecycleStepStatus.Active },
      metadata: { field: 'status', workflowStepId: saved.workflowStepId, taskId: step!.taskId },
    });

    await this.sync.syncTaskFromSteps(manager, step!.taskId);
    return saved;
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
      projectId: task.projectId,
      action: ActivityAction.Updated,
      actorId: actorId ?? null,
      oldValue: String(previousAttempt),
      newValue: String(targetAttempt),
    });

    return { previousAttempt, newAttempt: targetAttempt };
  }

}
