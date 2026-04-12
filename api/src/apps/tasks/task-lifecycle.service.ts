import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import {
  AnyPhaseStatus,
  DesignStatus,
  DevStatus,
  EpicStatus,
  PhaseType,
  ReviewRoundStatus,
  TaskDoneStatus,
  TaskOverallStatus,
  TaskType,
} from '@/common/enums/domain.enums';
import {
  canTransition,
  isReviewStatus,
  isTerminalStatus,
  stepKeysForPhase,
} from '@/common/enums/phase-transitions';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

/**
 * Encapsulates task lifecycle rules:
 * - auto-create phases + steps when a task is created
 * - validate phase transitions
 * - create/close review rounds on review state entry/exit
 * - derive task.overall_status + done_status from phase states
 */
@Injectable()
export class TaskLifecycleService {
  /**
   * Create the two phases (DESIGN + DEVELOPMENT) with their step rows for a
   * newly-created task. Only applies to TASK/BUG types; EPIC uses a simpler
   * state machine and does not get phases.
   */
  async initializePhases(manager: EntityManager, task: Task): Promise<TaskPhase[]> {
    if (task.type === TaskType.Epic) return [];

    const phases: TaskPhase[] = [];
    for (const phaseType of [PhaseType.Design, PhaseType.Development]) {
      const phase = manager.create(TaskPhase, {
        taskId: task.id,
        phaseType,
        status: TaskPhase.initialStatus(phaseType),
        estimatedTotalMinutes: 0,
      });
      const saved = await manager.save(TaskPhase, phase);
      phases.push(saved);

      const stepKeys = stepKeysForPhase(phaseType);
      const steps = stepKeys.map((stepKey, idx) =>
        manager.create(PhaseStep, {
          taskPhaseId: saved.id,
          stepKey,
          position: idx,
        }),
      );
      await manager.save(PhaseStep, steps);
    }
    return phases;
  }

  /**
   * Execute a phase status transition. Returns the updated phase.
   *
   * - Validates the transition is legal for the phase type.
   * - On entering a review status, opens a new ReviewRound (round N = prior+1).
   * - On moving from a review status via APPROVED → Completed, closes the
   *   round as APPROVED.
   * - On moving from review to PENDING_*_FIXES or FIX_*_COMMENTS, closes the
   *   round as CHANGES_REQUESTED.
   * - Updates startedAt / completedAt timestamps.
   * - Recomputes task.overall_status afterwards.
   */
  async transitionPhase(
    manager: EntityManager,
    phase: TaskPhase,
    toStatus: AnyPhaseStatus,
    opts: { feedback?: string; reviewerId?: number | null } = {},
  ): Promise<TaskPhase> {
    if (!canTransition(phase.phaseType, phase.status, toStatus)) {
      ExceptionUtility.unprocessable(
        `Illegal transition for ${phase.phaseType} phase: ${phase.status} → ${toStatus}`,
      );
    }

    const fromStatus = phase.status;
    const wasReview = isReviewStatus(phase.phaseType, fromStatus);
    const nowReview = isReviewStatus(phase.phaseType, toStatus);
    const nowTerminal = isTerminalStatus(phase.phaseType, toStatus);

    // Opening a review round
    if (!wasReview && nowReview) {
      const priorCount = await manager.count(ReviewRound, { where: { taskPhaseId: phase.id } });
      const round = manager.create(ReviewRound, {
        taskPhaseId: phase.id,
        roundNumber: priorCount + 1,
        status: ReviewRoundStatus.InReview,
        reviewerId: opts.reviewerId ?? null,
        startedAt: new Date(),
      });
      await manager.save(ReviewRound, round);
    }

    // Closing a review round (review → something else)
    if (wasReview && !nowReview) {
      const openRound = await manager.findOne(ReviewRound, {
        where: { taskPhaseId: phase.id, status: ReviewRoundStatus.InReview },
        order: { roundNumber: 'DESC' },
      });
      if (openRound) {
        if (nowTerminal) {
          openRound.status = ReviewRoundStatus.Approved;
        } else {
          openRound.status = ReviewRoundStatus.ChangesRequested;
          if (opts.feedback) openRound.feedback = opts.feedback;
        }
        openRound.completedAt = new Date();
        await manager.save(ReviewRound, openRound);
      }
    }

    phase.status = toStatus;
    if (!phase.startedAt && fromStatus !== toStatus) {
      phase.startedAt = new Date();
    }
    if (nowTerminal) {
      phase.completedAt = new Date();
    } else if (phase.completedAt && !nowTerminal) {
      phase.completedAt = null;
    }

    const saved = await manager.save(TaskPhase, phase);

    // Recompute task overall status
    await this.recomputeTaskStatus(manager, phase.taskId);

    return saved;
  }

  /**
   * Derive `task.overall_status` from its phases:
   * - both phases Completed → DONE
   * - any phase past Idle → ACTIVE
   * - otherwise → TODO
   * Does not touch cancelled tasks.
   */
  async recomputeTaskStatus(manager: EntityManager, taskId: number): Promise<Task> {
    const task = await manager.findOne(Task, { where: { id: taskId } });
    if (!task) ExceptionUtility.notFound('Task', taskId);
    if (task!.overallStatus === TaskOverallStatus.Cancelled) return task!;

    if (task!.type === TaskType.Epic) {
      // Derive epic status from child tasks
      const children = await manager.find(Task, { where: { parentTaskId: task!.id } });
      if (children.length === 0) {
        task!.epicStatus = EpicStatus.Todo;
        task!.overallStatus = TaskOverallStatus.Todo;
      } else {
        const allDone = children.every((c) => c.overallStatus === TaskOverallStatus.Done);
        const anyActive = children.some(
          (c) =>
            c.overallStatus === TaskOverallStatus.Active || c.overallStatus === TaskOverallStatus.Done,
        );
        if (allDone) {
          task!.epicStatus = EpicStatus.Completed;
          task!.overallStatus = TaskOverallStatus.Done;
        } else if (anyActive) {
          task!.epicStatus = EpicStatus.InProgress;
          task!.overallStatus = TaskOverallStatus.Active;
        } else {
          task!.epicStatus = EpicStatus.Todo;
          task!.overallStatus = TaskOverallStatus.Todo;
        }
      }
      return manager.save(Task, task!);
    }

    const phases = await manager.find(TaskPhase, { where: { taskId: task!.id } });
    const designPhase = phases.find((p) => p.phaseType === PhaseType.Design);
    const devPhase = phases.find((p) => p.phaseType === PhaseType.Development);

    const bothCompleted =
      designPhase?.status === DesignStatus.Completed && devPhase?.status === DevStatus.Completed;
    const anyActive =
      (designPhase && designPhase.status !== DesignStatus.Idle) ||
      (devPhase && devPhase.status !== DevStatus.Idle);

    if (bothCompleted) {
      task!.overallStatus = TaskOverallStatus.Done;
      if (!task!.doneStatus) task!.doneStatus = TaskDoneStatus.PendingDeployment;
    } else if (anyActive) {
      task!.overallStatus = TaskOverallStatus.Active;
      task!.doneStatus = null;
    } else {
      task!.overallStatus = TaskOverallStatus.Todo;
      task!.doneStatus = null;
    }

    return manager.save(Task, task!);
  }

  /**
   * Advance a completed task through its post-phase deployment states.
   */
  async advanceDoneStatus(
    manager: EntityManager,
    task: Task,
    toStatus: TaskDoneStatus,
  ): Promise<Task> {
    if (task.overallStatus !== TaskOverallStatus.Done) {
      ExceptionUtility.unprocessable('Task must be in DONE state to advance done_status');
    }
    const order: TaskDoneStatus[] = [
      TaskDoneStatus.PendingDeployment,
      TaskDoneStatus.PendingDemo,
      TaskDoneStatus.PendingDocumentation,
      TaskDoneStatus.Completed,
    ];
    const currentIdx = order.indexOf(task.doneStatus ?? TaskDoneStatus.PendingDeployment);
    const toIdx = order.indexOf(toStatus);
    if (toIdx < currentIdx) {
      ExceptionUtility.unprocessable(`Cannot move done_status backward from ${task.doneStatus} to ${toStatus}`);
    }
    task.doneStatus = toStatus;
    return manager.save(Task, task);
  }
}
