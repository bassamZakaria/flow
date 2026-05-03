import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';

@Injectable()
export class LifecycleAssigneeSyncService {
  async syncTaskFromSteps(manager: EntityManager, taskId: number): Promise<void> {
    const task = await manager.findOne(Task, { where: { id: taskId } });
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });

    const current = this.pickCurrent(steps, task?.currentStepId ?? null);

    const allIds = Array.from(
      new Set(
        steps.flatMap((s) => (s.assigneeIds ?? []).map((id) => Number(id))).filter(Number.isFinite),
      ),
    ).map(String);

    const estimateSum = steps.reduce(
      (sum, s) => sum + (s.estimatedMinutes ?? 0),
      0,
    );

    // Task.assigneeId mirrors the *primary* (first) assignee of the active step
    // so single-assignee notifications, filters, and dashboard widgets keep working.
    const primaryRaw = current?.assigneeIds?.[0];
    const primary = primaryRaw != null ? Number(primaryRaw) : null;

    await manager.update(Task, taskId, {
      assigneeId: primary != null && Number.isFinite(primary) ? primary : null,
      allAssigneeIds: allIds.length ? allIds : null,
      estimatedTotalMinutes: estimateSum,
    });
  }

  private pickCurrent(
    steps: TaskLifecycleStep[],
    currentStepId: number | null,
  ): TaskLifecycleStep | null {
    if (currentStepId != null) {
      const byCurrent = steps.find(s => s.workflowStepId === currentStepId);
      if (byCurrent) return byCurrent;
    }
    const active = steps.find((s) => s.status === LifecycleStepStatus.Active);
    if (active) return active;
    const open = steps.find(
      (s) =>
        s.status !== LifecycleStepStatus.Done &&
        s.status !== LifecycleStepStatus.Skipped,
    );
    if (open) return open;
    const done = [...steps]
      .reverse()
      .find((s) => s.status === LifecycleStepStatus.Done);
    return done ?? null;
  }
}
