import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';

export interface MigrationPreview {
  added: WorkflowStep[];
  removed: WorkflowStep[];
  renamed: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  kept: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  currentMappable: boolean;
}

@Injectable()
export class WorkflowMigrationService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(TaskLifecycleStep) private readonly lifecycle: Repository<TaskLifecycleStep>,
    @InjectRepository(WorkflowStep) private readonly steps: Repository<WorkflowStep>,
    @InjectRepository(WorkflowVersion) private readonly versions: Repository<WorkflowVersion>,
  ) {}

  async previewTask(taskUuid: string, targetVersionUuid: string): Promise<MigrationPreview> {
    const task = await this.tasks.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task not found');
    if (!task!.workflowVersionId) ExceptionUtility.badRequest('Task has no workflow version');
    const targetVersion = await this.versions.findOne({ where: { uuid: targetVersionUuid } });
    if (!targetVersion) ExceptionUtility.notFound('Target version not found');

    const sourceSteps = await this.steps.find({ where: { workflowVersionId: task!.workflowVersionId! } });
    const targetSteps = await this.steps.find({ where: { workflowVersionId: targetVersion!.id } });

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

    const currentLifecycle = await this.lifecycle.find({
      where: { taskId: task!.id, status: LifecycleStepStatus.Active },
      relations: { workflowStep: true },
    });
    const currentMappable =
      currentLifecycle.length === 0 || targetByUuid.has(currentLifecycle[0].workflowStep.uuid);

    return { added, removed, renamed, kept, currentMappable };
  }

  async migrateTask(taskUuid: string, targetVersionUuid: string): Promise<Task> {
    const preview = await this.previewTask(taskUuid, targetVersionUuid);
    if (!preview.currentMappable) {
      ExceptionUtility.badRequest('Current step does not exist in target version; cannot auto-migrate');
    }

    return this.dataSource.transaction(async (tx) => {
      const task = await tx.findOne(Task, { where: { uuid: taskUuid } });
      const targetVersion = await tx.findOne(WorkflowVersion, { where: { uuid: targetVersionUuid } });
      const targetSteps = await tx.find(WorkflowStep, {
        where: { workflowVersionId: targetVersion!.id }, order: { position: 'ASC' },
      });
      const oldRows = await tx.find(TaskLifecycleStep, {
        where: { taskId: task!.id }, relations: { workflowStep: true },
      });
      const oldByUuid = new Map(oldRows.map(r => [r.workflowStep.uuid, r]));

      await tx.delete(TaskLifecycleStep, { taskId: task!.id });

      const newRows = targetSteps.map((s, idx) => {
        const old = oldByUuid.get(s.uuid);
        return tx.create(TaskLifecycleStep, {
          taskId: task!.id, workflowStepId: s.id, position: idx,
          status: old?.status ?? LifecycleStepStatus.Todo,
          attemptNumber: old?.attemptNumber ?? 1,
          assigneeId: old?.assigneeId ?? null,
          estimatedMinutes: old?.estimatedMinutes ?? null,
          timeSpentMinutes: old?.timeSpentMinutes ?? 0,
          enteredAt: old?.enteredAt ?? null,
          completedAt: old?.completedAt ?? null,
        });
      });
      await tx.save(TaskLifecycleStep, newRows);

      task!.workflowVersionId = targetVersion!.id;
      await tx.save(Task, task!);
      return task!;
    });
  }
}
