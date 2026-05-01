import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { ActivityService } from '../activity/activity.service';
import { ActivityAction, LifecycleStepStatus, TaskOverallStatus, TaskType } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { EntityManager } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { WorkflowAssignment } from '@/data-service/entities/workflow/workflow-assignment.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowConnection } from '@/data-service/entities/workflow/workflow-connection.entity';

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
    workflowVersionId: 10,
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

/** Stub the WorkflowVersion + Workflow lookups that transitionTo always performs. */
function stubWorkflowLookups(
  manager: jest.Mocked<EntityManager>,
  enforceConnections = false,
): void {
  (manager.findOne as jest.Mock)
    .mockResolvedValueOnce({ id: 10, workflowId: 99 })       // WorkflowVersion
    .mockResolvedValueOnce({ id: 99, enforceConnections });  // Workflow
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

    it('Plain → Plain succeeds and marks current Done + target Active', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Plain });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock).mockResolvedValueOnce([activeRow, targetRow]);
      stubWorkflowLookups(manager, false);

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

    it('entering a Terminal step sets task.overallStatus = Done', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Terminal });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });

      (manager.find as jest.Mock).mockResolvedValueOnce([activeRow, targetRow]);
      stubWorkflowLookups(manager, false);

      await service.transitionTo(manager, task, 'step-2-uuid');

      const savedCalls = (manager.save as jest.Mock).mock.calls;
      const taskSaveWithDone = savedCalls.find(
        (c: unknown[]) => (c[1] as Task)?.overallStatus === TaskOverallStatus.Done,
      );
      expect(taskSaveWithDone).toBeDefined();
    });

    it('entering a Gate auto-skips and transitions to the next step', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step2 = makeStep({ id: 2, uuid: 'step-2-uuid', behaviorKind: WorkflowStepBehavior.Gate });
      const step3 = makeStep({ id: 3, uuid: 'step-3-uuid', behaviorKind: WorkflowStepBehavior.Plain });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const gateRow = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: step2, status: LifecycleStepStatus.Todo, position: 1 });
      const nextRow = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: step3, status: LifecycleStepStatus.Todo, position: 2 });

      const allRows = [activeRow, gateRow, nextRow];

      // Call sequence for find (enforceConnections=false skips computeReachableStepIds):
      //  1. lifecycle rows for first transitionTo(step-2-uuid)
      //  2. phases for gate dispatch ordering
      //  3. steps for gate dispatch ordering
      //  4. lifecycle rows for recursive transitionTo(step-3-uuid) inside gate dispatch
      (manager.find as jest.Mock)
        .mockResolvedValueOnce(allRows)                    // [1] lifecycle rows
        .mockResolvedValueOnce([{ id: 100, position: 0 }]) // [2] phases in gate loop
        .mockResolvedValueOnce([step1, step2, step3])      // [3] steps in gate loop
        .mockResolvedValueOnce(allRows);                   // [4] lifecycle rows for recursive call

      // findOne sequence:
      //  1+2. version + workflow for first transitionTo
      //  3+4. version + workflow for recursive transitionTo
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce({ id: 10, workflowId: 99 })
        .mockResolvedValueOnce({ id: 99, enforceConnections: false })
        .mockResolvedValueOnce({ id: 10, workflowId: 99 })
        .mockResolvedValueOnce({ id: 99, enforceConnections: false });

      await service.transitionTo(manager, task, 'step-2-uuid');

      const activatedSteps = (manager.save as jest.Mock).mock.calls
        .filter((c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Active)
        .map((c: unknown[]) => (c[1] as TaskLifecycleStep).workflowStepId);

      expect(activatedSteps).toContain(3);
    });
  });

  describe('transitionTo with enforceConnections', () => {
    it('allows free movement when enforceConnections is false', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const step1 = makeStep({ id: 1, uuid: 'step-1-uuid', behaviorKind: WorkflowStepBehavior.Plain });
      const step3 = makeStep({ id: 3, uuid: 'step-3-uuid', behaviorKind: WorkflowStepBehavior.Terminal });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: step1, status: LifecycleStepStatus.Active });
      const targetRow = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: step3, status: LifecycleStepStatus.Todo, position: 2 });

      (manager.find as jest.Mock).mockResolvedValueOnce([activeRow, targetRow]);
      stubWorkflowLookups(manager, false);

      await expect(service.transitionTo(manager, task, 'step-3-uuid')).resolves.toBeDefined();
    });

    it('allows movement along an explicit connection when enforced', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const stepA = makeStep({ id: 1, uuid: 'step-a-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 0 });
      const stepB = makeStep({ id: 2, uuid: 'step-b-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 1 });
      const stepC = makeStep({ id: 3, uuid: 'step-c-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 2 });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepA, status: LifecycleStepStatus.Active, position: 0 });
      const rowB = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepB, status: LifecycleStepStatus.Todo, position: 1 });
      const rowC = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: stepC, status: LifecycleStepStatus.Todo, position: 2 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, rowB, rowC])   // lifecycle rows
        .mockResolvedValueOnce([{ id: 100, position: 0 }]) // phases in computeReachableStepIds
        .mockResolvedValueOnce([stepA, stepB, stepC])      // steps in computeReachableStepIds
        .mockResolvedValueOnce([{ workflowVersionId: 10, fromStepId: 1, toStepId: 3 } as WorkflowConnection]); // explicit connection A→C

      stubWorkflowLookups(manager, true);

      await expect(service.transitionTo(manager, task, 'step-c-uuid')).resolves.toBeDefined();
    });

    it('rejects movement to an unreachable step when enforced and no override', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const stepA = makeStep({ id: 1, uuid: 'step-a-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 0 });
      const stepB = makeStep({ id: 2, uuid: 'step-b-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 1 });
      const stepC = makeStep({ id: 3, uuid: 'step-c-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 2 });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepA, status: LifecycleStepStatus.Active, position: 0 });
      const rowB = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepB, status: LifecycleStepStatus.Todo, position: 1 });
      const rowC = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: stepC, status: LifecycleStepStatus.Todo, position: 2 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, rowB, rowC])   // lifecycle rows
        .mockResolvedValueOnce([{ id: 100, position: 0 }]) // phases in computeReachableStepIds
        .mockResolvedValueOnce([stepA, stepB, stepC])      // steps in computeReachableStepIds
        .mockResolvedValueOnce([]);                        // no explicit connections

      stubWorkflowLookups(manager, true);

      await expect(service.transitionTo(manager, task, 'step-c-uuid')).rejects.toThrow(/not reachable/i);
    });

    it('allows movement to an unreachable step when override=true', async () => {
      const manager = makeMockManager();
      const task = makeTask();
      const stepA = makeStep({ id: 1, uuid: 'step-a-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 0 });
      const stepB = makeStep({ id: 2, uuid: 'step-b-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 1 });
      const stepC = makeStep({ id: 3, uuid: 'step-c-uuid', behaviorKind: WorkflowStepBehavior.Plain, position: 2 });

      const activeRow = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepA, status: LifecycleStepStatus.Active, position: 0 });
      const rowB = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepB, status: LifecycleStepStatus.Todo, position: 1 });
      const rowC = makeLifecycleRow({ id: 3, workflowStepId: 3, workflowStep: stepC, status: LifecycleStepStatus.Todo, position: 2 });

      (manager.find as jest.Mock)
        .mockResolvedValueOnce([activeRow, rowB, rowC])   // lifecycle rows
        .mockResolvedValueOnce([{ id: 100, position: 0 }]) // phases in computeReachableStepIds
        .mockResolvedValueOnce([stepA, stepB, stepC])      // steps in computeReachableStepIds
        .mockResolvedValueOnce([]);                        // no explicit connections

      stubWorkflowLookups(manager, true);

      await expect(
        service.transitionTo(manager, task, 'step-c-uuid', null, { override: true }),
      ).resolves.toBeDefined();

      expect(activityService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: ActivityAction.LifecycleTransitionOverride,
          metadata: expect.objectContaining({ override: true }),
        }),
      );
    });
  });
});
