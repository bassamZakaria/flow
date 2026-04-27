import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';

@Injectable()
export class LifecycleAssigneeSyncService {
  async syncTaskFromSteps(manager: EntityManager, taskId: number): Promise<void> {
    const steps = await manager.find(TaskLifecycleStep, {
      where: { taskId },
      relations: { workflowStep: true },
      order: { position: 'ASC' },
    });

    const active = this.pickActive(steps);

    const allIds = Array.from(
      new Set(
        steps
          .filter(s => s.assigneeId != null)
          .map(s => s.assigneeId as number),
      ),
    ).map(String);

    const estimateSum = steps.reduce(
      (sum, s) => sum + (s.estimatedMinutes ?? 0),
      0,
    );

    await manager.update(Task, taskId, {
      assigneeId: active?.assigneeId ?? null,
      allAssigneeIds: allIds.length ? allIds : null,
      estimatedTotalMinutes: estimateSum,
    });
  }

  private pickActive(steps: TaskLifecycleStep[]): TaskLifecycleStep | null {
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
