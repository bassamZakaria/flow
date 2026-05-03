import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';

function makeStep(
  overrides: Partial<Omit<TaskLifecycleStep, 'assigneeIds'>> & { assigneeId?: number | null; assigneeIds?: string[] | null } = {},
): TaskLifecycleStep {
  // Convenience: tests can pass `assigneeId: N` and we wrap it as a single-element array.
  const { assigneeId, assigneeIds, ...rest } = overrides;
  const ids =
    assigneeIds !== undefined
      ? assigneeIds
      : assigneeId != null
      ? [String(assigneeId)]
      : null;
  return {
    taskId: 1,
    workflowStepId: 1,
    workflowStep: {} as WorkflowStep,
    status: LifecycleStepStatus.Todo,
    position: 0,
    attemptNumber: 1,
    timeSpentMinutes: 0,
    assigneeIds: ids,
    estimatedMinutes: null,
    ...rest,
  } as TaskLifecycleStep;
}

function makeMockManager(
  steps: TaskLifecycleStep[],
  task: Partial<Task> = { id: 1, currentStepId: null },
): jest.Mocked<EntityManager> {
  return {
    findOne: jest.fn().mockResolvedValue(task),
    find: jest.fn().mockResolvedValue(steps),
    update: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<EntityManager>;
}

describe('LifecycleAssigneeSyncService', () => {
  let service: LifecycleAssigneeSyncService;

  beforeEach(() => {
    service = new LifecycleAssigneeSyncService();
  });

  it('sets Task.assigneeId to the active step assignee', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Done, assigneeId: 10 }),
      makeStep({ position: 1, status: LifecycleStepStatus.Active, assigneeId: 20 }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    expect(updateCall[2]).toMatchObject({ assigneeId: 20 });
  });

  it('falls back to first non-done/non-skipped step when no active step', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Done, assigneeId: 10 }),
      makeStep({ position: 1, status: LifecycleStepStatus.Todo, assigneeId: 30 }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    expect(updateCall[2]).toMatchObject({ assigneeId: 30 });
  });

  it('falls back to the last Done step when all steps are done or skipped', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Done, assigneeId: 10 }),
      makeStep({ position: 1, status: LifecycleStepStatus.Done, assigneeId: 20 }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    expect(updateCall[2]).toMatchObject({ assigneeId: 20 });
  });

  it('collects deduped allAssigneeIds from all steps with an assignee', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Done, assigneeId: 10 }),
      makeStep({ position: 1, status: LifecycleStepStatus.Active, assigneeId: 20 }),
      makeStep({ position: 2, status: LifecycleStepStatus.Todo, assigneeId: 10 }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    const ids = (updateCall[2] as Partial<Task>).allAssigneeIds?.map(Number).sort();
    expect(ids).toEqual([10, 20].sort());
  });

  it('sums estimatedTotalMinutes across all steps', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Done, estimatedMinutes: 30 }),
      makeStep({ position: 1, status: LifecycleStepStatus.Active, estimatedMinutes: 120 }),
      makeStep({ position: 2, status: LifecycleStepStatus.Todo, estimatedMinutes: 60 }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    expect(updateCall[2]).toMatchObject({ estimatedTotalMinutes: 210 });
  });

  it('sets assigneeId to null when no steps have an assignee', async () => {
    const steps = [
      makeStep({ position: 0, status: LifecycleStepStatus.Active, assigneeId: null }),
    ];
    const manager = makeMockManager(steps);

    await service.syncTaskFromSteps(manager, 1);

    const updateCall = (manager.update as jest.Mock).mock.calls[0];
    expect(updateCall[2]).toMatchObject({ assigneeId: null });
  });
});
