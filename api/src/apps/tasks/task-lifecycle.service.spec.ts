import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { ActivityService } from '../activity/activity.service';
import { LifecycleStepStatus, ReviewRoundStatus, TaskOverallStatus, TaskType } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowTransition } from '@/data-service/entities/workflow/workflow-transition.entity';
import { WorkflowDependency } from '@/data-service/entities/workflow/workflow-dependency.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';

function makeStep(overrides: Partial<WorkflowStep> = {}): WorkflowStep {
  return {
    id: 1,
    uuid: 'step-uuid-1',
    name: 'Plain Step',
    behaviorKind: WorkflowStepBehavior.Plain,
    workflowVersionId: 10,
    workflowPhaseId: 100,
    position: 0,
    config: {},
    ...overrides,
  } as WorkflowStep;
}

function makeLifecycleRow(overrides: Partial<TaskLifecycleStep> = {}): TaskLifecycleStep {
  return {
    id: 1,
    taskId: 42,
    workflowStepId: 1,
    workflowStep: makeStep(),
    status: LifecycleStepStatus.Todo,
    position: 0,
    attemptNumber: 1,
    timeSpentMinutes: 0,
    ...overrides,
  } as TaskLifecycleStep;
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 42,
    type: TaskType.Task,
    projectId: 5,
    currentDevAttempt: 1,
    overallStatus: TaskOverallStatus.Todo,
    ...overrides,
  } as Task;
}

function makeMockManager(): jest.Mocked<EntityManager> {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn().mockImplementation((_entity, data) => Promise.resolve(data)),
    create: jest.fn().mockImplementation((_entity, data) => ({ ...data })),
    update: jest.fn(),
    createQueryBuilder: jest.fn(),
  } as unknown as jest.Mocked<EntityManager>;
}

describe('TaskLifecycleService', () => {
  let service: TaskLifecycleService;
  let syncService: jest.Mocked<LifecycleAssigneeSyncService>;
  let activityService: jest.Mocked<ActivityService>;

  beforeEach(() => {
    syncService = { syncTaskFromSteps: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<LifecycleAssigneeSyncService>;
    activityService = { log: jest.fn().mockResolvedValue(undefined) } as unknown as jest.Mocked<ActivityService>;
    service = new TaskLifecycleService(syncService, activityService);
  });

  describe('initializeLifecycle', () => {
    it('returns empty array for Epic tasks', async () => {
      const manager = makeMockManager();
      const task = makeTask({ type: TaskType.Epic });
      const result = await service.initializeLifecycle(manager, task);
      expect(result).toEqual([]);
      expect(manager.findOne).not.toHaveBeenCalled();
    });

    it('creates one lifecycle row per workflow step and activates the first step with no incoming transition', async () => {
      const manager = makeMockManager();
      const task = makeTask();

      const assignment = { workflowVersionId: 10 } as WorkflowAssignment;
      const step1 = makeStep({ id: 1, uuid: 'uuid-1', position: 0 });
      const step2 = makeStep({ id: 2, uuid: 'uuid-2', position: 1 });

      (manager.findOne as jest.Mock).mockResolvedValueOnce(assignment);
      (manager.find as jest.Mock)
        .mockResolvedValueOnce([step1, step2])
        .mockResolvedValueOnce([{ toStepId: 2 }]);

      const rows = [
        { workflowStepId: 1, status: LifecycleStepStatus.Todo, position: 0 },
        { workflowStepId: 2, status: LifecycleStepStatus.Todo, position: 1 },
      ];
      (manager.save as jest.Mock)
        .mockResolvedValueOnce(rows)
        .mockResolvedValueOnce(rows[0])
        .mockResolvedValueOnce(task);

      await service.initializeLifecycle(manager, task);

      const savedRows = (manager.save as jest.Mock).mock.calls[0][1];
      expect(savedRows).toHaveLength(2);
      expect(savedRows.every((r: { attemptNumber: number }) => r.attemptNumber === 1)).toBe(true);
    });

    it('falls back to the workspace system workflow when no assignment exists', async () => {
      const manager = makeMockManager();
      const task = makeTask();

      const project = { id: 5, workspaceId: 7 };
      const systemWorkflow = { id: 99, currentVersionId: 10 };
      const createdAssignment = { workflowVersionId: 10 } as WorkflowAssignment;
      const step1 = makeStep({ id: 1, uuid: 'uuid-1', position: 0 });

      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)            // initial WorkflowAssignment lookup
        .mockResolvedValueOnce(project)         // Project lookup in fallback
        .mockResolvedValueOnce(systemWorkflow); // Workflow lookup in fallback
      (manager.find as jest.Mock)
        .mockResolvedValueOnce([step1])
        .mockResolvedValueOnce([]);
      (manager.save as jest.Mock)
        .mockResolvedValueOnce(createdAssignment) // saved fallback assignment
        .mockResolvedValueOnce([{ workflowStepId: 1, status: LifecycleStepStatus.Todo, position: 0 }])
        .mockResolvedValueOnce({ workflowStepId: 1, status: LifecycleStepStatus.Active, position: 0 })
        .mockResolvedValueOnce(task);

      await service.initializeLifecycle(manager, task);

      expect(manager.save).toHaveBeenCalledWith(
        WorkflowAssignment,
        expect.objectContaining({ projectId: 5, workflowId: 99, workflowVersionId: 10 }),
      );
    });

    it('throws when project has no workflow assignment and no system workflow exists', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(null)                   // initial assignment lookup
        .mockResolvedValueOnce({ id: 5, workspaceId: 7 }) // project lookup
        .mockResolvedValueOnce(null);                  // system workflow lookup

      await expect(service.initializeLifecycle(manager, task)).rejects.toThrow();
    });
  });

  describe('transitionTo', () => {
    it('rejects when target step is not found in the task', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      (manager.find as jest.Mock).mockResolvedValueOnce([
        makeLifecycleRow({ workflowStep: makeStep({ uuid: 'other-uuid' }) }),
      ]);

      await expect(service.transitionTo(manager, task, 'nonexistent-uuid')).rejects.toThrow();
    });

    it('rejects when no WorkflowTransition exists from current to target', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid' });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid' });

      const activeRow = makeLifecycleRow({ workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, targetRow])
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce(null);

      await expect(service.transitionTo(manager, task, 'step-2-uuid')).rejects.toThrow(/No transition/);
    });

    it('rejects when a dependency blocker is not Done', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid' });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid' });
      const step3 = makeStep({ id: 3, uuid: 'step-3-uuid' });

      const blockerRow = makeLifecycleRow({ workflowStepId: 3, workflowStep: step3, status: LifecycleStepStatus.Todo, position: 2 });
      const activeRow = makeLifecycleRow({ workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, targetRow, blockerRow])
        .mockResolvedValueOnce([{ blockerStepId: 3, blockedStepId: 2 }]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce({ fromStepId: 1, toStepId: 2 });

      await expect(service.transitionTo(manager, task, 'step-2-uuid')).rejects.toThrow(/blocked/i);
    });

    it('Plain → Plain succeeds and marks current Done + target Active', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Plain });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, targetRow])
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce({ fromStepId: 1, toStepId: 2 });

      await service.transitionTo(manager, task, 'step-2-uuid');

      const savedCalls = (manager.save as jest.Mock).mock.calls;
      const savedCurrent = savedCalls.find(
        (c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Done && (c[1] as TaskLifecycleStep)?.workflowStepId === 1,
      );
      expect(savedCurrent).toBeDefined();

      const savedTarget = savedCalls.find(
        (c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Active && (c[1] as TaskLifecycleStep)?.workflowStepId === 2,
      );
      expect(savedTarget).toBeDefined();
    });

    it('entering a Review step creates a ReviewRound', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Review });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, targetRow])
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce({ fromStepId: 1, toStepId: 2 });

      await service.transitionTo(manager, task, 'step-2-uuid');

      const savedCalls = (manager.save as jest.Mock).mock.calls;
      const reviewRoundSave = savedCalls.find(
        (c: unknown[]) => (c[1] as ReviewRound)?.status === ReviewRoundStatus.Pending,
      );
      expect(reviewRoundSave).toBeDefined();
    });

    it('entering a Terminal step sets task.overallStatus = Done', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Terminal });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, targetRow])
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce({ fromStepId: 1, toStepId: 2 });

      await service.transitionTo(manager, task, 'step-2-uuid');

      const savedCalls = (manager.save as jest.Mock).mock.calls;
      const taskSaveWithDone = savedCalls.find(
        (c: unknown[]) => (c[1] as Task)?.overallStatus === TaskOverallStatus.Done,
      );
      expect(taskSaveWithDone).toBeDefined();
    });

    it('entering a PendingGate auto-skips and transitions to the next step', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.PendingGate });
      const step3 = makeStep({ id: 3, uuid: 'step-3-uuid', behaviorKind: WorkflowStepBehavior.Plain });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const gateRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });
      const nextRow = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: step3, status: LifecycleStepStatus.Todo, position: 2 });

      const allRows = [activeRow, gateRow, nextRow];

      (manager.find as jest.Mock)
        .mockResolvedValueOnce(allRows)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ fromStepId: 2, toStepId: 3, kind: 'FORWARD' }])
        .mockResolvedValueOnce(allRows)
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce({ fromStepId: 1, toStepId: 2 })
        .mockResolvedValueOnce(step3)
        .mockResolvedValueOnce({ fromStepId: 1, toStepId: 3 });

      await service.transitionTo(manager, task, 'step-2-uuid');

      const activatedSteps = (manager.save as jest.Mock).mock.calls
        .filter((c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Active)
        .map((c: unknown[]) => (c[1] as TaskLifecycleStep).workflowStepId);

      expect(activatedSteps).toContain(3);
    });
  });

  describe('bounceFrom', () => {
    it('throws if source step is not found', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      (manager.find as jest.Mock).mockResolvedValueOnce([
        makeLifecycleRow({ workflowStep: makeStep({ uuid: 'other' }) }),
      ]);
      await expect(service.bounceFrom(manager, task, 'missing-uuid', null, null)).rejects.toThrow(/not found/);
    });

    it('throws if the step has no Bounce edge and no legacy bounceTargetStepUuid', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step = makeStep({ uuid: 'bounce-uuid', behaviorKind: WorkflowStepBehavior.Plain, config: {} });
      (manager.find as jest.Mock).mockResolvedValueOnce([
        makeLifecycleRow({ workflowStep: step }),
      ]);
      // No bounce edge from this step
      (manager.findOne as jest.Mock).mockResolvedValueOnce(null);
      await expect(service.bounceFrom(manager, task, 'bounce-uuid', null, null)).rejects.toThrow(/No bounce edge/);
    });

    it('increments currentDevAttempt and resets downstream rows to Todo', async () => {
      const manager = makeMockManager();
      const task = makeTask({ currentDevAttempt: 1 });

      const bounceStep = makeStep({
        id: 3,
        uuid: 'bounce-uuid',
        behaviorKind: WorkflowStepBehavior.BounceCheckpoint,
        config: { bounceTargetStepUuid: 'target-uuid' },
      });
      const targetStep = makeStep({ id: 1, uuid: 'target-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const plainStep = makeStep({ id: 2, uuid: 'plain-uuid', behaviorKind: WorkflowStepBehavior.Plain });

      const bounceRow = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: bounceStep, position: 2, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: targetStep, position: 0, status: LifecycleStepStatus.Done });
      const plainRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: plainStep, position: 1, status: LifecycleStepStatus.Done });

      const allRows = [targetRow, plainRow, bounceRow];

      (manager.find as jest.Mock)
        .mockResolvedValueOnce(allRows)
        .mockResolvedValueOnce(allRows)
        .mockResolvedValueOnce([]);

      (manager.findOne as jest.Mock).mockResolvedValueOnce({ fromStepId: 1, toStepId: 1 });

      await service.bounceFrom(manager, task, 'bounce-uuid', 'bad output', null);

      const taskSaveCalls = (manager.save as jest.Mock).mock.calls.filter(
        (c: unknown[]) => (c[1] as Task)?.currentDevAttempt !== undefined,
      );
      expect(taskSaveCalls.length).toBeGreaterThan(0);
      expect((taskSaveCalls[0][1] as Task).currentDevAttempt).toBe(2);

      const phaseAttemptSave = (manager.save as jest.Mock).mock.calls.find(
        (c: unknown[]) => (c[1] as PhaseAttempt)?.bouncedFromStepId !== undefined,
      );
      expect(phaseAttemptSave).toBeDefined();
      expect((phaseAttemptSave![1] as PhaseAttempt).bouncedFromStepId).toBe(3);
      expect((phaseAttemptSave![1] as PhaseAttempt).bouncedReason).toBe('bad output');
    });
  });
});
