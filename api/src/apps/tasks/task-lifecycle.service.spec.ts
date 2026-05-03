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

    it('Plain → Plain marks current Done + target Todo (user must Start to make Active)', async () => {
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
        (c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Todo && (c[1] as TaskLifecycleStep)?.workflowStepId === 2,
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
      //  2. outgoing connections in gate loop (empty = pass-through)
      //  3. incoming connections in gate loop (empty = pass-through)
      //  4. phases for gate dispatch ordering
      //  5. steps for gate dispatch ordering
      //  6. lifecycle rows for recursive transitionTo(step-3-uuid) inside gate dispatch
      (manager.find as jest.Mock)
        .mockResolvedValueOnce(allRows)                    // [1] lifecycle rows
        .mockResolvedValueOnce([])                         // [2] outgoing
        .mockResolvedValueOnce([])                         // [3] incoming
        .mockResolvedValueOnce([{ id: 100, position: 0 }]) // [4] phases in gate loop
        .mockResolvedValueOnce([step1, step2, step3])      // [5] steps in gate loop
        .mockResolvedValueOnce(allRows);                   // [6] lifecycle rows for recursive call

      // findOne sequence:
      //  1+2. version + workflow for first transitionTo
      //  3+4. version + workflow for recursive transitionTo
      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce({ id: 10, workflowId: 99 })
        .mockResolvedValueOnce({ id: 99, enforceConnections: false })
        .mockResolvedValueOnce({ id: 10, workflowId: 99 })
        .mockResolvedValueOnce({ id: 99, enforceConnections: false });

      await service.transitionTo(manager, task, 'step-2-uuid');

      // Gate auto-progresses past step 2 (Done) and lands on step 3 in Todo
      // — the user must press Start to make step 3 Active.
      const landedTodoSteps = (manager.save as jest.Mock).mock.calls
        .filter((c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Todo)
        .map((c: unknown[]) => (c[1] as TaskLifecycleStep).workflowStepId);
      expect(landedTodoSteps).toContain(3);

      const doneSteps = (manager.save as jest.Mock).mock.calls
        .filter((c: unknown[]) => (c[1] as TaskLifecycleStep)?.status === LifecycleStepStatus.Done)
        .map((c: unknown[]) => (c[1] as TaskLifecycleStep).workflowStepId);
      expect(doneSteps).toContain(2);
    });
  });

  describe('startStep', () => {
    it('flips the current Todo row to Active and refreshes enteredAt', async () => {
      const manager = makeMockManager();
      const step = makeStep({ id: 1, uuid: 'step-1-uuid' });
      const row = makeLifecycleRow({
        id: 1,
        uuid: 'lr-uuid',
        workflowStepId: 1,
        workflowStep: step,
        status: LifecycleStepStatus.Todo,
        enteredAt: new Date('2020-01-01T00:00:00Z'),
      });
      const task = makeTask({ currentStepId: 1 });

      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(row)   // TaskLifecycleStep lookup
        .mockResolvedValueOnce(task); // Task lookup

      const before = Date.now();
      await service.startStep(manager, 'lr-uuid');

      const savedRow = (manager.save as jest.Mock).mock.calls.find(
        (c: unknown[]) => (c[1] as TaskLifecycleStep)?.uuid === 'lr-uuid',
      )?.[1] as TaskLifecycleStep;
      expect(savedRow.status).toBe(LifecycleStepStatus.Active);
      expect(new Date(savedRow.enteredAt!).getTime()).toBeGreaterThanOrEqual(before);
    });

    it('rejects starting a step that is not the current step', async () => {
      const manager = makeMockManager();
      const step = makeStep({ id: 2, uuid: 'step-2-uuid' });
      const row = makeLifecycleRow({
        uuid: 'lr-uuid',
        workflowStepId: 2,
        workflowStep: step,
        status: LifecycleStepStatus.Todo,
      });
      const task = makeTask({ currentStepId: 1 });

      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(row)
        .mockResolvedValueOnce(task);

      await expect(service.startStep(manager, 'lr-uuid')).rejects.toThrow(/current step/i);
    });

    it('is a no-op when the step is already Active', async () => {
      const manager = makeMockManager();
      const step = makeStep({ id: 1, uuid: 'step-1-uuid' });
      const row = makeLifecycleRow({
        uuid: 'lr-uuid',
        workflowStepId: 1,
        workflowStep: step,
        status: LifecycleStepStatus.Active,
      });
      const task = makeTask({ currentStepId: 1 });

      (manager.findOne as jest.Mock)
        .mockResolvedValueOnce(row)
        .mockResolvedValueOnce(task);

      await service.startStep(manager, 'lr-uuid');
      expect(manager.save).not.toHaveBeenCalled();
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

  describe('getGroupedLifecycle', () => {
    function makeQueryBuilder(rows: TaskLifecycleStep[]) {
      return {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(rows),
      };
    }

    it('marks phases that lie after the active step as PENDING even when their steps are still Done from a previous attempt (loop-back)', async () => {
      const manager = makeMockManager();

      const phaseDev = { id: 100, uuid: 'phase-dev', name: 'Development', color: '#000', position: 0 };
      const phaseDemo = { id: 200, uuid: 'phase-demo', name: 'Demo', color: '#000', position: 1 };

      const stepDev = makeStep({ id: 1, uuid: 'step-dev', position: 0, workflowPhaseId: 100 });
      const stepDemo = makeStep({ id: 2, uuid: 'step-demo', position: 1, workflowPhaseId: 200 });
      (stepDev as unknown as { workflowPhase: unknown }).workflowPhase = phaseDev;
      (stepDemo as unknown as { workflowPhase: unknown }).workflowPhase = phaseDemo;

      // Loop-back state: dev is Active again; demo still holds Done from the previous attempt
      const rowDev = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepDev, status: LifecycleStepStatus.Active, position: 0 });
      const rowDemo = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepDemo, status: LifecycleStepStatus.Done, position: 1 });

      (manager.createQueryBuilder as jest.Mock).mockReturnValue(makeQueryBuilder([rowDev, rowDemo]));
      (manager.find as jest.Mock).mockResolvedValue([]); // PhaseAttempt query

      const task = makeTask();
      const result = await service.getGroupedLifecycle(manager, task);

      const dev = result.phases.find(p => p.phaseUuid === 'phase-dev');
      const demo = result.phases.find(p => p.phaseUuid === 'phase-demo');
      expect(dev?.status).toBe('ACTIVE');
      expect(demo?.status).toBe('PENDING');
    });

    it('still marks earlier phases as COMPLETED when all of their steps are Done/Skipped', async () => {
      const manager = makeMockManager();

      const phaseDesign = { id: 50, uuid: 'phase-design', name: 'Design', color: '#000', position: 0 };
      const phaseDev = { id: 100, uuid: 'phase-dev', name: 'Development', color: '#000', position: 1 };

      const stepDesign = makeStep({ id: 1, uuid: 'step-design', position: 0, workflowPhaseId: 50 });
      const stepDev = makeStep({ id: 2, uuid: 'step-dev', position: 1, workflowPhaseId: 100 });
      (stepDesign as unknown as { workflowPhase: unknown }).workflowPhase = phaseDesign;
      (stepDev as unknown as { workflowPhase: unknown }).workflowPhase = phaseDev;

      const rowDesign = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepDesign, status: LifecycleStepStatus.Done, position: 0 });
      const rowDev = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepDev, status: LifecycleStepStatus.Active, position: 1 });

      (manager.createQueryBuilder as jest.Mock).mockReturnValue(makeQueryBuilder([rowDesign, rowDev]));
      (manager.find as jest.Mock).mockResolvedValue([]);

      const task = makeTask();
      const result = await service.getGroupedLifecycle(manager, task);

      expect(result.phases.find(p => p.phaseUuid === 'phase-design')?.status).toBe('COMPLETED');
      expect(result.phases.find(p => p.phaseUuid === 'phase-dev')?.status).toBe('ACTIVE');
    });

    it('marks all phases COMPLETED when no step is active and all steps are Done (terminal task)', async () => {
      const manager = makeMockManager();

      const phaseDev = { id: 100, uuid: 'phase-dev', name: 'Development', color: '#000', position: 0 };
      const phaseDemo = { id: 200, uuid: 'phase-demo', name: 'Demo', color: '#000', position: 1 };

      const stepDev = makeStep({ id: 1, uuid: 'step-dev', position: 0, workflowPhaseId: 100 });
      const stepDemo = makeStep({ id: 2, uuid: 'step-demo', position: 1, workflowPhaseId: 200 });
      (stepDev as unknown as { workflowPhase: unknown }).workflowPhase = phaseDev;
      (stepDemo as unknown as { workflowPhase: unknown }).workflowPhase = phaseDemo;

      const rowDev = makeLifecycleRow({ id: 1, workflowStepId: 1, workflowStep: stepDev, status: LifecycleStepStatus.Done, position: 0 });
      const rowDemo = makeLifecycleRow({ id: 2, workflowStepId: 2, workflowStep: stepDemo, status: LifecycleStepStatus.Done, position: 1 });

      (manager.createQueryBuilder as jest.Mock).mockReturnValue(makeQueryBuilder([rowDev, rowDemo]));
      (manager.find as jest.Mock).mockResolvedValue([]);

      const task = makeTask();
      const result = await service.getGroupedLifecycle(manager, task);

      expect(result.phases.find(p => p.phaseUuid === 'phase-dev')?.status).toBe('COMPLETED');
      expect(result.phases.find(p => p.phaseUuid === 'phase-demo')?.status).toBe('COMPLETED');
    });
  });
});
