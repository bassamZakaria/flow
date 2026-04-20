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
import { STEP_TO_PHASE } from '@/common/utils/step-to-phase';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@Injectable()
export class TaskLifecycleService {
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

    const targetStep = steps.find((s) => s.stepKey === toStepKey);
    if (!targetStep) ExceptionUtility.badRequest(`Unknown lifecycle step: ${toStepKey}`);

    const activeStep = steps.find((s) => s.status === LifecycleStepStatus.Active);
    const fromStepKey = activeStep?.stepKey ?? null;

    if (fromStepKey === toStepKey) return task;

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
    task.overallStatus = toStepKey === LifecycleStepKey.Done
      ? TaskOverallStatus.Done
      : TaskOverallStatus.Active;
    return manager.save(Task, task);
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

    if (task.lifecycleStatus === LifecycleStepKey.Done) {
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
}
