import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import {
  LifecycleStepKey,
  LifecycleStepStatus,
  LIFECYCLE_STEP_ORDER,
  PhaseType,
  REVIEW_STEPS,
  ReviewRoundStatus,
  TaskOverallStatus,
  TaskType,
} from '@/common/enums/domain.enums';
import { DEVELOPMENT_PHASE_STEPS, DEMO_PHASE_STEPS, STEP_TO_PHASE } from '@/common/utils/step-to-phase';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';

export interface GroupedPhase {
  phaseType: PhaseType;
  currentAttempt: number;
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
  totalTimeMinutes: number;
  steps: TaskLifecycleStep[];
  previousAttempts?: PreviousAttempt[];
}

export interface PreviousAttempt {
  attemptNumber: number;
  startedAt: Date;
  completedAt: Date | null;
  totalTimeMinutes: number;
  bouncedFromStep: LifecycleStepKey | null;
  bouncedReason: string | null;
  steps: TaskLifecycleStep[];
}

export interface GroupedLifecycle {
  currentPhase: PhaseType;
  currentDevAttempt: number;
  phases: GroupedPhase[];
}

@Injectable()
export class TaskLifecycleService {
  constructor(private readonly sync: LifecycleAssigneeSyncService) {}

  async initializeLifecycle(manager: EntityManager, task: Task): Promise<TaskLifecycleStep[]> {
    if (task.type === TaskType.Epic) return [];

    const now = new Date();

    const steps = LIFECYCLE_STEP_ORDER.map((stepKey, idx) =>
      manager.create(TaskLifecycleStep, {
        taskId: task.id,
        stepKey,
        phaseType: STEP_TO_PHASE[stepKey],
        attemptNumber: 1,
        status: LifecycleStepStatus.Todo,
        position: idx,
      }),
    );
    const saved = await manager.save(TaskLifecycleStep, steps);

    // Open initial Design phase attempt
    await manager.save(
      PhaseAttempt,
      manager.create(PhaseAttempt, {
        taskId: task.id,
        phaseType: PhaseType.Design,
        attemptNumber: 1,
        startedAt: now,
      }),
    );

    // Update task
    task.currentPhase = PhaseType.Design;
    task.currentDevAttempt = 1;
    await manager.save(Task, task);

    return saved;
  }

  async transitionTo(
    manager: EntityManager,
    task: Task,
    toStepKey: LifecycleStepKey,
    actorId?: number | null,
  ): Promise<Task> {
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      order: { position: 'ASC' },
    });
    if (steps.length === 0) ExceptionUtility.badRequest('Task has no lifecycle steps');

    // Multiple rows can share a stepKey once Dev has been retried (attempts #2+),
    // so scope the lookup to the attempt currently in play for the target phase.
    const targetPhase = STEP_TO_PHASE[toStepKey];
    const targetAttempt =
      targetPhase === PhaseType.Development ? task.currentDevAttempt : 1;
    const targetStep = steps.find(
      (s) => s.stepKey === toStepKey && s.attemptNumber === targetAttempt,
    );
    if (!targetStep) ExceptionUtility.badRequest(`Unknown lifecycle step: ${toStepKey}`);

    const activeStep = steps.find((s) => s.status === LifecycleStepStatus.Active);
    const fromStepKey = activeStep?.stepKey ?? null;

    if (fromStepKey === toStepKey) return task;

    // Special case: DEMO -> PENDING_DEVELOPMENT is a "demo bounce"
    if (fromStepKey === LifecycleStepKey.Demo && toStepKey === LifecycleStepKey.PendingDevelopment) {
      return this.bounceFromDemo(manager, task, null, actorId);
    }

    const now = new Date();

    // Close the currently active step
    if (activeStep) {
      const duration = activeStep.enteredAt
        ? Math.max(1, Math.round((now.getTime() - new Date(activeStep.enteredAt).getTime()) / 60000))
        : 0;
      activeStep.timeSpentMinutes += duration;
      activeStep.status = LifecycleStepStatus.Done;
      activeStep.completedAt = now;
      await manager.save(TaskLifecycleStep, activeStep);

      // Close review round if leaving a review step
      if (REVIEW_STEPS.includes(activeStep.stepKey)) {
        await this.closeReviewRound(manager, activeStep, targetStep!);
      }
    }

    // Determine direction
    const fromIdx = activeStep ? steps.indexOf(activeStep) : -1;
    const toIdx = steps.indexOf(targetStep!);
    const movingForward = toIdx > fromIdx;

    // Mark intermediate steps as SKIPPED (only when moving forward)
    if (movingForward && fromIdx >= 0) {
      for (let i = fromIdx + 1; i < toIdx; i++) {
        if (steps[i].status === LifecycleStepStatus.Todo) {
          steps[i].status = LifecycleStepStatus.Skipped;
          await manager.save(TaskLifecycleStep, steps[i]);
        }
      }
    }

    // Reset downstream steps on a backward move so later phases don't stay
    // COMPLETED when we re-enter an earlier phase. Only touch rows that
    // belong to the current attempt for their phase (preserving prior-
    // attempt history) and skip the target itself.
    if (!movingForward && fromIdx >= 0) {
      const targetLogicalIdx = LIFECYCLE_STEP_ORDER.indexOf(toStepKey);
      for (const s of steps) {
        const rowIdx = LIFECYCLE_STEP_ORDER.indexOf(s.stepKey);
        if (rowIdx <= targetLogicalIdx) continue;
        const phase = STEP_TO_PHASE[s.stepKey];
        const currentAttemptForPhase =
          phase === PhaseType.Development ? task.currentDevAttempt : 1;
        if (s.attemptNumber !== currentAttemptForPhase) continue;
        if (s.status === LifecycleStepStatus.Todo) continue;
        s.status = LifecycleStepStatus.Todo;
        s.enteredAt = null;
        s.completedAt = null;
        s.timeSpentMinutes = 0;
        await manager.save(TaskLifecycleStep, s);
      }
    }

    // Activate the target step
    targetStep!.status = LifecycleStepStatus.Active;
    targetStep!.enteredAt = now;
    targetStep!.completedAt = null;
    await manager.save(TaskLifecycleStep, targetStep!);

    // Open review round if entering a review step
    if (REVIEW_STEPS.includes(toStepKey)) {
      await this.openReviewRound(manager, targetStep!);
    }

    // Log the transition
    const logDuration = activeStep?.enteredAt
      ? Math.max(1, Math.round((now.getTime() - new Date(activeStep.enteredAt).getTime()) / 60000))
      : null;
    await manager.save(
      TaskStatusLog,
      manager.create(TaskStatusLog, {
        taskId: task.id,
        fromStep: fromStepKey,
        toStep: toStepKey,
        durationMinutes: logDuration,
        actorId: actorId ?? null,
        changedAt: now,
      }),
    );

    // Update task — phase and step
    const newPhase = STEP_TO_PHASE[toStepKey];
    await this.rotatePhaseAttempt(manager, task, newPhase);
    task.currentPhase = newPhase;
    task.lifecycleStatus = toStepKey;
    task.overallStatus = toStepKey === LifecycleStepKey.Deployed
      ? TaskOverallStatus.Done
      : TaskOverallStatus.Active;
    const saved = await manager.save(Task, task);
    await this.sync.syncTaskFromSteps(manager, task.id);
    return saved;
  }

  async bounceFromDemo(
    manager: EntityManager,
    task: Task,
    feedback: string | null,
    actorId?: number | null,
  ): Promise<Task> {
    const now = new Date();
    const newAttemptNumber = task.currentDevAttempt + 1;

    // 1. Find and close the active DEMO step (if any)
    const demoStep = await manager.findOne(TaskLifecycleStep, {
      where: {
        taskId: task.id,
        stepKey: LifecycleStepKey.Demo,
        attemptNumber: 1,
      },
    });
    if (!demoStep) {
      ExceptionUtility.badRequest('Cannot bounce — task has no Demo step');
    }
    if (demoStep!.status === LifecycleStepStatus.Active && demoStep!.enteredAt) {
      const duration = Math.max(
        1,
        Math.round((now.getTime() - new Date(demoStep!.enteredAt).getTime()) / 60000),
      );
      demoStep!.timeSpentMinutes += duration;
    }
    demoStep!.status = LifecycleStepStatus.Done;
    demoStep!.completedAt = now;
    await manager.save(TaskLifecycleStep, demoStep!);

    // 2. Close the open Demo PhaseAttempt
    const openDemoAttempt = await manager
      .createQueryBuilder(PhaseAttempt, 'pa')
      .where('pa.taskId = :taskId', { taskId: task.id })
      .andWhere('pa.phaseType = :phaseType', { phaseType: PhaseType.Demo })
      .andWhere('pa.completedAt IS NULL')
      .getOne();
    if (openDemoAttempt) {
      openDemoAttempt.completedAt = now;
      const sum = await manager
        .createQueryBuilder(TaskLifecycleStep, 'st')
        .select('COALESCE(SUM(st.timeSpentMinutes), 0)', 'total')
        .where('st.taskId = :taskId', { taskId: task.id })
        .andWhere('st.phaseType = :phaseType', { phaseType: PhaseType.Demo })
        .getRawOne<{ total: string }>();
      openDemoAttempt.totalTimeMinutes = parseInt(sum?.total ?? '0', 10);
      await manager.save(PhaseAttempt, openDemoAttempt);
    }

    // 3. Reset Demo phase steps to TODO
    await manager
      .createQueryBuilder()
      .update(TaskLifecycleStep)
      .set({ status: LifecycleStepStatus.Todo, enteredAt: null, completedAt: null, timeSpentMinutes: 0 })
      .where('taskId = :taskId', { taskId: task.id })
      .andWhere('phaseType = :phaseType', { phaseType: PhaseType.Demo })
      .execute();

    // 4. Insert fresh Development step rows with attemptNumber = N+1
    const lastPosition = await manager
      .createQueryBuilder(TaskLifecycleStep, 'st')
      .select('MAX(st.position)', 'max')
      .where('st.taskId = :taskId', { taskId: task.id })
      .getRawOne<{ max: number | null }>();
    let nextPos = (lastPosition?.max ?? 0) + 1;

    const newDevSteps = DEVELOPMENT_PHASE_STEPS.map((stepKey) =>
      manager.create(TaskLifecycleStep, {
        taskId: task.id,
        stepKey,
        phaseType: PhaseType.Development,
        attemptNumber: newAttemptNumber,
        status: stepKey === LifecycleStepKey.PendingDevelopment
          ? LifecycleStepStatus.Active
          : LifecycleStepStatus.Todo,
        position: nextPos++,
        enteredAt: stepKey === LifecycleStepKey.PendingDevelopment ? now : null,
      }),
    );
    await manager.save(TaskLifecycleStep, newDevSteps);

    // 5. Ensure Development PhaseAttempt 1 exists (may be missing if dev was skipped)
    const devAttempt1 = await manager.findOne(PhaseAttempt, {
      where: { taskId: task.id, phaseType: PhaseType.Development, attemptNumber: 1 },
    });
    if (!devAttempt1) {
      await manager.save(
        PhaseAttempt,
        manager.create(PhaseAttempt, {
          taskId: task.id,
          phaseType: PhaseType.Development,
          attemptNumber: 1,
          startedAt: now,
          completedAt: now,
        }),
      );
    }

    // Open new Development PhaseAttempt
    await manager.save(
      PhaseAttempt,
      manager.create(PhaseAttempt, {
        taskId: task.id,
        phaseType: PhaseType.Development,
        attemptNumber: newAttemptNumber,
        startedAt: now,
        bouncedFromStep: LifecycleStepKey.Demo,
        bouncedReason: feedback ?? null,
      }),
    );

    // 6. Log the transition
    await manager.save(
      TaskStatusLog,
      manager.create(TaskStatusLog, {
        taskId: task.id,
        fromStep: LifecycleStepKey.Demo,
        toStep: LifecycleStepKey.PendingDevelopment,
        durationMinutes: null,
        actorId: actorId ?? null,
        changedAt: now,
      }),
    );

    // 7. Update task
    task.currentDevAttempt = newAttemptNumber;
    task.currentPhase = PhaseType.Development;
    task.lifecycleStatus = LifecycleStepKey.PendingDevelopment;
    task.overallStatus = TaskOverallStatus.Active;
    const saved = await manager.save(Task, task);

    await this.sync.syncTaskFromSteps(manager, saved.id);

    return saved;
  }

  /**
   * PR7: Recompute task.estimatedTotalMinutes from the sum of every lifecycle step's
   * estimate. Call after any insert/update/delete of lifecycle step rows that might
   * change the total (step delete, bounce re-spawn, step create).
   */
  async recomputeTaskEstimate(manager: EntityManager, taskId: number): Promise<void> {
    const rows = await manager.find(TaskLifecycleStep, { where: { taskId } });
    const total = rows.reduce((sum, r) => sum + (r.estimatedMinutes ?? 0), 0);
    await manager.update(Task, taskId, { estimatedTotalMinutes: total });
  }

  /**
   * PR7: Recompute the sum of step time across the current attempt for a given phase
   * and write it to that PhaseAttempt row. Call whenever an attempt closes.
   */
  async recomputeAttemptTotals(
    manager: EntityManager,
    taskId: number,
    phaseType: PhaseType,
    attemptNumber: number,
  ): Promise<void> {
    const attempt = await manager.findOne(PhaseAttempt, {
      where: { taskId, phaseType, attemptNumber },
    });
    if (!attempt) return;
    const sum = await manager
      .createQueryBuilder(TaskLifecycleStep, 'st')
      .select('COALESCE(SUM(st.timeSpentMinutes), 0)', 'total')
      .where('st.taskId = :taskId', { taskId })
      .andWhere('st.phaseType = :phaseType', { phaseType })
      .andWhere('st.attemptNumber = :attemptNumber', { attemptNumber })
      .getRawOne<{ total: string }>();
    attempt.totalTimeMinutes = parseInt(sum?.total ?? '0', 10);
    await manager.save(PhaseAttempt, attempt);
  }

  async getGroupedLifecycle(manager: EntityManager, taskId: number): Promise<GroupedLifecycle> {
    const task = await manager.findOneOrFail(Task, { where: { id: taskId } });
    const allSteps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      relations: { assignee: true },
      order: { position: 'ASC' },
    });
    const allAttempts = await manager.find(PhaseAttempt, {
      where: { taskId },
      order: { attemptNumber: 'ASC' },
    });

    const phaseOrder: PhaseType[] = [
      PhaseType.Design,
      PhaseType.Development,
      PhaseType.Demo,
      PhaseType.Done,
    ];
    const phases: GroupedPhase[] = phaseOrder.map((phaseType) => {
      const currentAttempt =
        phaseType === PhaseType.Development ? task.currentDevAttempt : 1;

      const currentSteps = allSteps.filter(
        (s) => s.phaseType === phaseType && s.attemptNumber === currentAttempt,
      );

      const isCurrent = task.currentPhase === phaseType;
      const allDoneOrSkipped = currentSteps.length > 0 &&
        currentSteps.every(
          (s) => s.status === LifecycleStepStatus.Done || s.status === LifecycleStepStatus.Skipped,
        );
      const anyStarted = currentSteps.some(
        (s) => s.status !== LifecycleStepStatus.Todo,
      );
      let status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
      if (isCurrent) {
        status = 'ACTIVE';
      } else if (allDoneOrSkipped) {
        status = 'COMPLETED';
      } else if (!anyStarted) {
        status = 'PENDING';
      } else {
        status = 'COMPLETED';
      }

      const currentAttemptRow = allAttempts.find(
        (a) => a.phaseType === phaseType && a.attemptNumber === currentAttempt,
      );
      const totalTimeMinutes = currentAttemptRow?.totalTimeMinutes ??
        currentSteps.reduce((sum, s) => sum + s.timeSpentMinutes, 0);

      const previousAttempts: PreviousAttempt[] = allAttempts
        .filter((a) => a.phaseType === phaseType && a.attemptNumber < currentAttempt)
        .map((a) => {
          const nextAttempt = allAttempts.find(
            (n) => n.phaseType === phaseType && n.attemptNumber === a.attemptNumber + 1,
          );
          return {
            attemptNumber: a.attemptNumber,
            startedAt: a.startedAt,
            completedAt: a.completedAt ?? null,
            totalTimeMinutes: a.totalTimeMinutes,
            bouncedFromStep: nextAttempt?.bouncedFromStep ?? null,
            bouncedReason: nextAttempt?.bouncedReason ?? null,
            steps: allSteps.filter(
              (s) => s.phaseType === phaseType && s.attemptNumber === a.attemptNumber,
            ),
          };
        });

      return {
        phaseType,
        currentAttempt,
        status,
        totalTimeMinutes,
        steps: currentSteps,
        ...(previousAttempts.length > 0 ? { previousAttempts } : {}),
      };
    });

    return {
      currentPhase: task.currentPhase,
      currentDevAttempt: task.currentDevAttempt,
      phases,
    };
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

    if (task.lifecycleStatus === LifecycleStepKey.Deployed) {
      task.overallStatus = TaskOverallStatus.Done;
    } else if (task.lifecycleStatus) {
      task.overallStatus = TaskOverallStatus.Active;
    } else {
      task.overallStatus = TaskOverallStatus.Todo;
    }
    return manager.save(Task, task);
  }

  private async rotatePhaseAttempt(
    manager: EntityManager,
    task: Task,
    newPhase: PhaseType,
  ): Promise<void> {
    if (task.currentPhase === newPhase) return;

    const now = new Date();

    const openAttempts = await manager
      .createQueryBuilder(PhaseAttempt, 'pa')
      .where('pa.taskId = :taskId', { taskId: task.id })
      .andWhere('pa.phaseType = :phaseType', { phaseType: task.currentPhase })
      .andWhere('pa.completedAt IS NULL')
      .orderBy('pa.id', 'DESC')
      .getMany();

    if (openAttempts.length > 0) {
      const open = openAttempts[0];
      open.completedAt = now;
      const sum = await manager
        .createQueryBuilder(TaskLifecycleStep, 'st')
        .select('COALESCE(SUM(st.timeSpentMinutes), 0)', 'total')
        .where('st.taskId = :taskId', { taskId: task.id })
        .andWhere('st.phaseType = :phaseType', { phaseType: task.currentPhase })
        .andWhere('st.attemptNumber = :attemptNumber', { attemptNumber: open.attemptNumber })
        .getRawOne<{ total: string }>();
      open.totalTimeMinutes = parseInt(sum?.total ?? '0', 10);
      await manager.save(PhaseAttempt, open);
    }

    const expectedAttemptNumber =
      newPhase === PhaseType.Development ? task.currentDevAttempt : 1;

    const existing = await manager.findOne(PhaseAttempt, {
      where: { taskId: task.id, phaseType: newPhase, attemptNumber: expectedAttemptNumber },
    });
    if (existing) {
      existing.completedAt = null;
      await manager.save(PhaseAttempt, existing);
    } else {
      await manager.save(
        PhaseAttempt,
        manager.create(PhaseAttempt, {
          taskId: task.id,
          phaseType: newPhase,
          attemptNumber: expectedAttemptNumber,
          startedAt: now,
        }),
      );
    }
  }

  private async openReviewRound(manager: EntityManager, step: TaskLifecycleStep) {
    const priorCount = await manager.count(ReviewRound, { where: { taskLifecycleStepId: step.id } });
    await manager.save(
      ReviewRound,
      manager.create(ReviewRound, {
        taskLifecycleStepId: step.id,
        roundNumber: priorCount + 1,
        status: ReviewRoundStatus.InReview,
        startedAt: new Date(),
      }),
    );
  }

  private async closeReviewRound(
    manager: EntityManager,
    reviewStep: TaskLifecycleStep,
    targetStep: TaskLifecycleStep,
  ) {
    const openRound = await manager.findOne(ReviewRound, {
      where: { taskLifecycleStepId: reviewStep.id, status: ReviewRoundStatus.InReview },
      order: { roundNumber: 'DESC' },
    });
    if (!openRound) return;

    const targetPos = LIFECYCLE_STEP_ORDER.indexOf(targetStep.stepKey);
    const reviewPos = LIFECYCLE_STEP_ORDER.indexOf(reviewStep.stepKey);
    openRound.status = targetPos > reviewPos ? ReviewRoundStatus.Approved : ReviewRoundStatus.ChangesRequested;
    openRound.completedAt = new Date();
    await manager.save(ReviewRound, openRound);
  }

  async markDeployed(
    manager: EntityManager,
    task: Task,
    input: { version: string; deployedAt: Date | string },
    actorId?: number | null,
  ): Promise<Task> {
    if (task.type === TaskType.Epic) {
      ExceptionUtility.badRequest('Epics cannot be deployed');
    }
    const version = input.version?.trim();
    if (!version) ExceptionUtility.badRequest('Version is required');
    if (version.length > 64) ExceptionUtility.badRequest('Version must be 64 characters or fewer');

    const deployedAt = input.deployedAt instanceof Date ? input.deployedAt : new Date(input.deployedAt);
    if (isNaN(deployedAt.getTime())) ExceptionUtility.badRequest('deployedAt must be a valid date');
    const now = new Date();
    if (deployedAt.getTime() > now.getTime() + 24 * 60 * 60 * 1000) {
      ExceptionUtility.badRequest('deployedAt cannot be more than 1 day in the future');
    }

    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      order: { position: 'ASC' },
    });
    const pendingDeploy = steps.find(
      (s) => s.stepKey === LifecycleStepKey.PendingDeployment && s.attemptNumber === 1,
    );
    const deployedStep = steps.find(
      (s) => s.stepKey === LifecycleStepKey.Deployed && s.attemptNumber === 1,
    );
    if (!pendingDeploy || !deployedStep) {
      ExceptionUtility.badRequest('Task is not ready to be deployed');
    }

    if (pendingDeploy!.status === LifecycleStepStatus.Active && pendingDeploy!.enteredAt) {
      const duration = Math.max(
        1,
        Math.round((now.getTime() - new Date(pendingDeploy!.enteredAt).getTime()) / 60000),
      );
      pendingDeploy!.timeSpentMinutes += duration;
    }
    pendingDeploy!.status = LifecycleStepStatus.Done;
    pendingDeploy!.completedAt = now;
    await manager.save(TaskLifecycleStep, pendingDeploy!);

    deployedStep!.status = LifecycleStepStatus.Done;
    deployedStep!.enteredAt = deployedAt;
    deployedStep!.completedAt = deployedAt;
    await manager.save(TaskLifecycleStep, deployedStep!);

    await this.rotatePhaseAttempt(manager, task, PhaseType.Done);
    const doneAttempt = await manager.findOne(PhaseAttempt, {
      where: { taskId: task.id, phaseType: PhaseType.Done, attemptNumber: 1 },
    });
    if (doneAttempt) {
      doneAttempt.completedAt = now;
      await manager.save(PhaseAttempt, doneAttempt);
    }

    await manager.save(
      TaskStatusLog,
      manager.create(TaskStatusLog, {
        taskId: task.id,
        fromStep: LifecycleStepKey.PendingDeployment,
        toStep: LifecycleStepKey.Deployed,
        durationMinutes: null,
        actorId: actorId ?? null,
        changedAt: now,
      }),
    );

    task.currentPhase = PhaseType.Done;
    task.lifecycleStatus = LifecycleStepKey.Deployed;
    task.overallStatus = TaskOverallStatus.Done;
    task.deployedVersion = version;
    task.deployedAt = deployedAt;
    const saved = await manager.save(Task, task);
    await this.sync.syncTaskFromSteps(manager, task.id);
    return saved;
  }

  /**
   * Override the review round count on the task to `targetCount`. Deletes any
   * rounds above the target on the review step that currently has the most
   * rounds; the round at `targetCount` is reopened (IN_REVIEW, completedAt
   * cleared) and the task is parked on the review step.
   *
   * Accepts 1 ≤ targetCount ≤ current round count. Setting to the current
   * count is a no-op.
   */
  async setReviewRoundCount(
    manager: EntityManager,
    task: Task,
    targetCount: number,
    actorId?: number | null,
  ): Promise<{ stepKey: LifecycleStepKey; previousCount: number; newCount: number }> {
    if (!Number.isInteger(targetCount) || targetCount < 1) {
      ExceptionUtility.badRequest('Round count must be an integer ≥ 1');
    }

    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id },
      order: { position: 'ASC' },
    });
    const reviewSteps = steps.filter((s) => REVIEW_STEPS.includes(s.stepKey));

    let bestStep: TaskLifecycleStep | null = null;
    let bestRounds: ReviewRound[] = [];
    for (const step of reviewSteps) {
      const rounds = await manager.find(ReviewRound, {
        where: { taskLifecycleStepId: step.id },
        order: { roundNumber: 'ASC' },
      });
      if (rounds.length > bestRounds.length) {
        bestStep = step;
        bestRounds = rounds;
      }
    }

    const previousCount = bestRounds.length;
    if (!bestStep || previousCount === 0) {
      ExceptionUtility.badRequest('Task has no review rounds');
    }
    if (targetCount > previousCount) {
      ExceptionUtility.badRequest(
        `Cannot set round count to ${targetCount} — only ${previousCount} exist`,
      );
    }
    if (targetCount === previousCount) {
      return { stepKey: bestStep!.stepKey, previousCount, newCount: previousCount };
    }

    const toRemove = bestRounds.slice(targetCount);
    await manager.remove(ReviewRound, toRemove);

    const surviving = bestRounds[targetCount - 1];
    surviving.status = ReviewRoundStatus.InReview;
    surviving.completedAt = null;
    await manager.save(ReviewRound, surviving);

    const now = new Date();
    const activeStep = steps.find((s) => s.status === LifecycleStepStatus.Active);
    if (activeStep && activeStep.id !== bestStep!.id) {
      activeStep.status = LifecycleStepStatus.Todo;
      activeStep.enteredAt = null;
      await manager.save(TaskLifecycleStep, activeStep);
    }

    bestStep!.status = LifecycleStepStatus.Active;
    bestStep!.enteredAt = now;
    bestStep!.completedAt = null;
    await manager.save(TaskLifecycleStep, bestStep!);

    task.currentPhase = STEP_TO_PHASE[bestStep!.stepKey];
    task.lifecycleStatus = bestStep!.stepKey;
    task.overallStatus = TaskOverallStatus.Active;
    await manager.save(Task, task);

    await manager.save(
      TaskStatusLog,
      manager.create(TaskStatusLog, {
        taskId: task.id,
        fromStep: activeStep?.stepKey ?? null,
        toStep: bestStep!.stepKey,
        durationMinutes: null,
        actorId: actorId ?? null,
        changedAt: now,
      }),
    );

    await this.sync.syncTaskFromSteps(manager, task.id);

    return { stepKey: bestStep!.stepKey, previousCount, newCount: targetCount };
  }

  /**
   * Override the Development attempt counter to `targetAttempt`. Deletes
   * lifecycle steps + PhaseAttempt rows for every Dev attempt > target, reopens
   * the Demo phase, and parks the task on the Demo step (the state it was in
   * right before the first bounce that created target+1).
   *
   * Accepts 1 ≤ targetAttempt ≤ current. Setting to current is a no-op.
   */
  async setCurrentDevAttempt(
    manager: EntityManager,
    task: Task,
    targetAttempt: number,
    actorId?: number | null,
  ): Promise<{ previousAttempt: number; newAttempt: number }> {
    if (!Number.isInteger(targetAttempt) || targetAttempt < 1) {
      ExceptionUtility.badRequest('Attempt number must be an integer ≥ 1');
    }
    if (targetAttempt > task.currentDevAttempt) {
      ExceptionUtility.badRequest(
        `Cannot set attempt to ${targetAttempt} — current attempt is ${task.currentDevAttempt}`,
      );
    }
    const previousAttempt = task.currentDevAttempt;
    if (targetAttempt === previousAttempt) {
      return { previousAttempt, newAttempt: previousAttempt };
    }

    const stepsToDelete = await manager
      .createQueryBuilder(TaskLifecycleStep, 'st')
      .where('st.taskId = :taskId', { taskId: task.id })
      .andWhere('st.phaseType = :phaseType', { phaseType: PhaseType.Development })
      .andWhere('st.attemptNumber > :target', { target: targetAttempt })
      .getMany();
    if (stepsToDelete.length > 0) {
      await manager.remove(TaskLifecycleStep, stepsToDelete);
    }

    const attemptsToDelete = await manager
      .createQueryBuilder(PhaseAttempt, 'pa')
      .where('pa.taskId = :taskId', { taskId: task.id })
      .andWhere('pa.phaseType = :phaseType', { phaseType: PhaseType.Development })
      .andWhere('pa.attemptNumber > :target', { target: targetAttempt })
      .getMany();
    if (attemptsToDelete.length > 0) {
      await manager.remove(PhaseAttempt, attemptsToDelete);
    }

    const demoAttempt = await manager.findOne(PhaseAttempt, {
      where: { taskId: task.id, phaseType: PhaseType.Demo, attemptNumber: 1 },
    });
    if (demoAttempt) {
      demoAttempt.completedAt = null;
      await manager.save(PhaseAttempt, demoAttempt);
    }

    const now = new Date();
    const demoSteps = await manager.find(TaskLifecycleStep, {
      where: { taskId: task.id, phaseType: PhaseType.Demo, attemptNumber: 1 },
      order: { position: 'ASC' },
    });
    const demoStep = demoSteps.find((s) => s.stepKey === LifecycleStepKey.Demo);
    for (const step of demoSteps) {
      if (step.id === demoStep?.id) {
        step.status = LifecycleStepStatus.Active;
        step.enteredAt = now;
        step.completedAt = null;
      } else {
        step.status = LifecycleStepStatus.Done;
        step.completedAt = step.completedAt ?? now;
      }
      await manager.save(TaskLifecycleStep, step);
    }

    task.currentDevAttempt = targetAttempt;
    task.currentPhase = PhaseType.Demo;
    task.lifecycleStatus = LifecycleStepKey.Demo;
    task.overallStatus = TaskOverallStatus.Active;
    await manager.save(Task, task);

    await manager.save(
      TaskStatusLog,
      manager.create(TaskStatusLog, {
        taskId: task.id,
        fromStep: LifecycleStepKey.PendingDevelopment,
        toStep: LifecycleStepKey.Demo,
        durationMinutes: null,
        actorId: actorId ?? null,
        changedAt: now,
      }),
    );

    await this.sync.syncTaskFromSteps(manager, task.id);

    return { previousAttempt, newAttempt: targetAttempt };
  }

  async computeCurrentStep(
    manager: EntityManager,
    taskId: number,
  ): Promise<{ stepKey: LifecycleStepKey; attemptNumber: number } | null> {
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      order: { position: 'ASC' },
    });
    if (steps.length === 0) return null;

    const active = steps.find((s) => s.status === LifecycleStepStatus.Active);
    if (active) return { stepKey: active.stepKey, attemptNumber: active.attemptNumber };

    const done = [...steps].reverse().find((s) => s.status === LifecycleStepStatus.Done);
    if (done) return { stepKey: done.stepKey, attemptNumber: done.attemptNumber };

    return { stepKey: steps[0].stepKey, attemptNumber: steps[0].attemptNumber };
  }

  async computeCurrentStepsBulk(
    manager: EntityManager,
    taskIds: number[],
  ): Promise<Map<number, { stepKey: LifecycleStepKey; attemptNumber: number } | null>> {
    const result = new Map<number, { stepKey: LifecycleStepKey; attemptNumber: number } | null>();
    if (taskIds.length === 0) return result;
    const steps = await manager
      .createQueryBuilder(TaskLifecycleStep, 's')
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
      if (rows.length === 0) {
        result.set(taskId, null);
        continue;
      }
      const active = rows.find((s) => s.status === LifecycleStepStatus.Active);
      if (active) {
        result.set(taskId, { stepKey: active.stepKey, attemptNumber: active.attemptNumber });
        continue;
      }
      const done = [...rows].reverse().find((s) => s.status === LifecycleStepStatus.Done);
      result.set(
        taskId,
        done
          ? { stepKey: done.stepKey, attemptNumber: done.attemptNumber }
          : { stepKey: rows[0].stepKey, attemptNumber: rows[0].attemptNumber },
      );
    }
    return result;
  }
}
