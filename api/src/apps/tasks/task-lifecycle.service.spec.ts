import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { PhaseAttempt } from '@/data-service/entities/task/phase-attempt.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Folder } from '@/data-service/entities/folder.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import {
  LifecycleStepKey,
  LifecycleStepStatus,
  PhaseType,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';

describe('TaskLifecycleService', () => {
  let service: TaskLifecycleService;
  let dataSource: DataSource;
  let manager: EntityManager;
  let task: Task;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'sqlite',
      database: ':memory:',
      synchronize: true,
      entities: [Workspace, Space, Folder, Project, Board, BoardColumn, User, Task, TaskLifecycleStep, TaskStatusLog, ReviewRound, PhaseAttempt],
    });
    await dataSource.initialize();

    const module: TestingModule = await Test.createTestingModule({
      providers: [TaskLifecycleService, LifecycleAssigneeSyncService],
    }).compile();
    service = module.get(TaskLifecycleService);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  beforeEach(async () => {
    await dataSource.synchronize(true); // wipe between tests

    manager = dataSource.manager;

    // Minimal scaffolding
    const user = await manager.save(User, manager.create(User, {
      uuid: 'u-1', email: 'test@test.com', firstName: 'Test', lastName: 'User',
    }));
    const ws = await manager.save(Workspace, manager.create(Workspace, {
      uuid: 'ws-1', name: 'WS', slug: 'ws', color: '#000', ownerId: user.id,
    }));
    const space = await manager.save(Space, manager.create(Space, {
      uuid: 's-1', workspaceId: ws.id, name: 'General', color: '#000', position: 0,
    }));
    const project = await manager.save(Project, manager.create(Project, {
      uuid: 'p-1', name: 'P', key: 'P', color: '#000', workspaceId: ws.id, spaceId: space.id,
    }));
    task = await manager.save(Task, manager.create(Task, {
      uuid: 't-1',
      projectId: project.id,
      taskNumber: 1,
      title: 'Test',
      type: TaskType.Task,
      overallStatus: TaskOverallStatus.Todo,
      priority: TaskPriority.None,
    }));
  });

  describe('initializeLifecycle', () => {
    it('creates 17 steps for a TASK with phaseType denormalized and attemptNumber=1', async () => {
      await service.initializeLifecycle(manager, task);

      const steps = await manager.find(TaskLifecycleStep, { where: { taskId: task.id } });
      expect(steps.length).toBe(17);
      expect(steps.every((s) => s.attemptNumber === 1)).toBe(true);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.Research)?.phaseType).toBe(PhaseType.Design);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.Development)?.phaseType).toBe(PhaseType.Development);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.Demo)?.phaseType).toBe(PhaseType.Demo);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.PendingDeployment)?.phaseType).toBe(PhaseType.Done);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.Deployed)?.phaseType).toBe(PhaseType.Done);
    });

    it('opens a Design PhaseAttempt(attemptNumber=1) and sets task.currentPhase=DESIGN', async () => {
      await service.initializeLifecycle(manager, task);
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentPhase).toBe(PhaseType.Design);
      expect(refreshed.currentDevAttempt).toBe(1);

      const attempts = await manager.find(PhaseAttempt, { where: { taskId: task.id } });
      expect(attempts.length).toBe(1);
      expect(attempts[0].phaseType).toBe(PhaseType.Design);
      expect(attempts[0].attemptNumber).toBe(1);
      expect(attempts[0].completedAt).toBeNull();
    });

    it('returns empty array for EPIC tasks', async () => {
      const epic = await manager.save(Task, manager.create(Task, {
        uuid: 'e-1', projectId: task.projectId, taskNumber: 2, title: 'Epic',
        type: TaskType.Epic, overallStatus: TaskOverallStatus.Todo, priority: TaskPriority.None,
      }));
      const steps = await service.initializeLifecycle(manager, epic);
      expect(steps).toEqual([]);
      const attempts = await manager.find(PhaseAttempt, { where: { taskId: epic.id } });
      expect(attempts.length).toBe(0);
    });
  });

  describe('transitionTo — phase boundary', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
    });

    it('transitioning across a phase boundary closes the prior PhaseAttempt and opens a new one', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.Research);
      await service.transitionTo(manager, task, LifecycleStepKey.Development);

      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentPhase).toBe(PhaseType.Development);

      const attempts = await manager.find(PhaseAttempt, {
        where: { taskId: task.id },
        order: { id: 'ASC' },
      });
      expect(attempts.length).toBe(2);

      expect(attempts[0].phaseType).toBe(PhaseType.Design);
      expect(attempts[0].completedAt).not.toBeNull();
      expect(attempts[0].attemptNumber).toBe(1);

      expect(attempts[1].phaseType).toBe(PhaseType.Development);
      expect(attempts[1].completedAt).toBeNull();
      expect(attempts[1].attemptNumber).toBe(1);
    });

    it('transitioning within the same phase does NOT open a new PhaseAttempt', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.Research);
      await service.transitionTo(manager, task, LifecycleStepKey.Design);

      const attempts = await manager.find(PhaseAttempt, { where: { taskId: task.id } });
      expect(attempts.length).toBe(1);
      expect(attempts[0].phaseType).toBe(PhaseType.Design);
      expect(attempts[0].completedAt).toBeNull();
    });

    it('manual backward transition across phase boundary does NOT increment attempt counter', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.Development);
      await service.transitionTo(manager, task, LifecycleStepKey.Design);

      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(1);

      const designAttempts = await manager.find(PhaseAttempt, {
        where: { taskId: task.id, phaseType: PhaseType.Design },
      });
      expect(designAttempts.length).toBe(1);
      expect(designAttempts[0].completedAt).toBeNull();
    });
  });

  describe('transitionTo from DEMO to PENDING_DEVELOPMENT', () => {
    it('auto-runs the bounce flow (no feedback)', async () => {
      await service.initializeLifecycle(manager, task);
      await service.transitionTo(manager, task, LifecycleStepKey.Demo);

      await service.transitionTo(manager, task, LifecycleStepKey.PendingDevelopment);

      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(2);

      const devAttempts = await manager.find(PhaseAttempt, {
        where: { taskId: task.id, phaseType: PhaseType.Development },
        order: { attemptNumber: 'ASC' },
      });
      expect(devAttempts.length).toBe(2);
      expect(devAttempts[1].bouncedFromStep).toBe(LifecycleStepKey.Demo);
      expect(devAttempts[1].bouncedReason).toBeNull();
    });
  });

  describe('demo bounce (DEMO -> PENDING_DEVELOPMENT)', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
      await service.transitionTo(manager, task, LifecycleStepKey.Demo);
    });

    it('bouncing from DEMO to PENDING_DEVELOPMENT increments task.currentDevAttempt', async () => {
      await service.bounceFromDemo(manager, task, 'Logo placement is off');
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(2);
      expect(refreshed.currentPhase).toBe(PhaseType.Development);
      expect(refreshed.lifecycleStatus).toBe(LifecycleStepKey.PendingDevelopment);
    });

    it('inserts new Development step rows with attemptNumber=2', async () => {
      await service.bounceFromDemo(manager, task, null);
      const devStepsAttempt2 = await manager.find(TaskLifecycleStep, {
        where: { taskId: task.id, phaseType: PhaseType.Development, attemptNumber: 2 },
      });
      expect(devStepsAttempt2.length).toBe(6);
      expect(devStepsAttempt2.every((s) => s.status === LifecycleStepStatus.Todo
        || (s.stepKey === LifecycleStepKey.PendingDevelopment && s.status === LifecycleStepStatus.Active))).toBe(true);
    });

    it('preserves old Development step rows with attemptNumber=1', async () => {
      await service.bounceFromDemo(manager, task, null);
      const devStepsAttempt1 = await manager.find(TaskLifecycleStep, {
        where: { taskId: task.id, phaseType: PhaseType.Development, attemptNumber: 1 },
      });
      expect(devStepsAttempt1.length).toBe(6);
    });

    it('resets Demo phase steps (2 rows) to TODO', async () => {
      await service.bounceFromDemo(manager, task, null);
      const demoSteps = await manager.find(TaskLifecycleStep, {
        where: { taskId: task.id, phaseType: PhaseType.Demo },
      });
      expect(demoSteps.length).toBe(2);
      expect(demoSteps.every((s) => s.status === LifecycleStepStatus.Todo)).toBe(true);
    });

    it('opens new Development PhaseAttempt with bouncedFromStep=DEMO and bouncedReason=feedback', async () => {
      await service.bounceFromDemo(manager, task, 'Color palette wrong');
      const newAttempt = await manager.findOneOrFail(PhaseAttempt, {
        where: { taskId: task.id, phaseType: PhaseType.Development, attemptNumber: 2 },
      });
      expect(newAttempt.bouncedFromStep).toBe(LifecycleStepKey.Demo);
      expect(newAttempt.bouncedReason).toBe('Color palette wrong');
      expect(newAttempt.completedAt).toBeNull();
    });

    it('Go here during Dev attempt #2 activates the attempt-2 row, not attempt-1', async () => {
      await service.bounceFromDemo(manager, task, null);
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(2);

      await service.transitionTo(manager, refreshed, LifecycleStepKey.Development);

      const rows = await manager.find(TaskLifecycleStep, {
        where: {
          taskId: task.id,
          phaseType: PhaseType.Development,
          stepKey: LifecycleStepKey.Development,
        },
      });
      const attempt1 = rows.find((r) => r.attemptNumber === 1)!;
      const attempt2 = rows.find((r) => r.attemptNumber === 2)!;
      expect(attempt2.status).toBe(LifecycleStepStatus.Active);
      expect(attempt1.status).not.toBe(LifecycleStepStatus.Active);
    });
  });

  describe('getGroupedLifecycle', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
    });

    it('returns 4 phases (DESIGN, DEVELOPMENT, DEMO, DONE) with currentPhase + currentDevAttempt', async () => {
      const result = await service.getGroupedLifecycle(manager, task.id);
      expect(result.currentPhase).toBe(PhaseType.Design);
      expect(result.currentDevAttempt).toBe(1);
      expect(result.phases.length).toBe(4);
      expect(result.phases.map((p) => p.phaseType)).toEqual([
        PhaseType.Design, PhaseType.Development, PhaseType.Demo, PhaseType.Done,
      ]);
    });

    it('the active phase has status=ACTIVE, others=PENDING when no progress', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.Design);
      const result = await service.getGroupedLifecycle(manager, task.id);
      const design = result.phases.find((p) => p.phaseType === PhaseType.Design)!;
      const dev = result.phases.find((p) => p.phaseType === PhaseType.Development)!;
      expect(design.status).toBe('ACTIVE');
      expect(dev.status).toBe('PENDING');
    });

    it('after demo bounce, Development phase shows currentAttempt=2 and previousAttempts has attempt #1', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.Demo);
      await service.bounceFromDemo(manager, task, 'Try again');

      const result = await service.getGroupedLifecycle(manager, task.id);
      const dev = result.phases.find((p) => p.phaseType === PhaseType.Development)!;
      expect(dev.currentAttempt).toBe(2);
      expect(dev.steps.every((s) => s.attemptNumber === 2)).toBe(true);
      expect(dev.previousAttempts?.length).toBe(1);
      expect(dev.previousAttempts![0].attemptNumber).toBe(1);
      expect(dev.previousAttempts![0].bouncedFromStep).toBe(LifecycleStepKey.Demo);
      expect(dev.previousAttempts![0].bouncedReason).toBe('Try again');
    });
  });

  describe('markDeployed', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
      await service.transitionTo(manager, task, LifecycleStepKey.PendingDeployment);
    });

    it('marks PENDING_DEPLOYMENT done, writes version + date, flips status to DONE', async () => {
      const deployedAt = new Date('2026-04-23T10:00:00Z');
      const saved = await service.markDeployed(
        manager,
        task,
        { version: 'v1.4.2', deployedAt },
      );

      expect(saved.overallStatus).toBe(TaskOverallStatus.Done);
      expect(saved.currentPhase).toBe(PhaseType.Done);
      expect(saved.lifecycleStatus).toBe(LifecycleStepKey.Deployed);
      expect(saved.deployedVersion).toBe('v1.4.2');
      expect(saved.deployedAt?.toISOString()).toBe(deployedAt.toISOString());

      const steps = await manager.find(TaskLifecycleStep, { where: { taskId: task.id }, order: { position: 'ASC' } });
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.PendingDeployment)?.status).toBe(LifecycleStepStatus.Done);
      expect(steps.find((s) => s.stepKey === LifecycleStepKey.Deployed)?.status).toBe(LifecycleStepStatus.Done);
    });

    it('rejects empty version', async () => {
      await expect(
        service.markDeployed(manager, task, { version: '   ', deployedAt: new Date() }),
      ).rejects.toThrow(/version/i);
    });

    it('rejects deployedAt more than 1 day in the future', async () => {
      const tooFar = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
      await expect(
        service.markDeployed(manager, task, { version: 'v1', deployedAt: tooFar }),
      ).rejects.toThrow(/future/i);
    });
  });

  describe('setReviewRoundCount', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
      await service.transitionTo(manager, task, LifecycleStepKey.PrReview);
      await service.transitionTo(manager, task, LifecycleStepKey.FixReviewComments);
      await service.transitionTo(manager, task, LifecycleStepKey.PrReview);
      await service.transitionTo(manager, task, LifecycleStepKey.FixReviewComments);
      await service.transitionTo(manager, task, LifecycleStepKey.PrReview);
    });

    it('trims rounds above the target and reopens the surviving one', async () => {
      const stepRow = await manager.findOneOrFail(TaskLifecycleStep, {
        where: { taskId: task.id, stepKey: LifecycleStepKey.PrReview, attemptNumber: 1 },
      });
      const before = await manager.find(ReviewRound, {
        where: { taskLifecycleStepId: stepRow.id },
      });
      expect(before.length).toBe(3);

      const result = await service.setReviewRoundCount(manager, task, 1);
      expect(result.previousCount).toBe(3);
      expect(result.newCount).toBe(1);
      expect(result.stepKey).toBe(LifecycleStepKey.PrReview);

      const after = await manager.find(ReviewRound, {
        where: { taskLifecycleStepId: stepRow.id },
        order: { roundNumber: 'ASC' },
      });
      expect(after.length).toBe(1);
      expect(after[0].roundNumber).toBe(1);
      expect(after[0].completedAt).toBeNull();
    });

    it('puts the task back on the review step after trimming', async () => {
      await service.setReviewRoundCount(manager, task, 2);
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.lifecycleStatus).toBe(LifecycleStepKey.PrReview);
      expect(refreshed.overallStatus).toBe(TaskOverallStatus.Active);
    });

    it('setting count equal to current count is a no-op', async () => {
      const result = await service.setReviewRoundCount(manager, task, 3);
      expect(result.previousCount).toBe(3);
      expect(result.newCount).toBe(3);
    });

    it('rejects target greater than current count', async () => {
      await expect(service.setReviewRoundCount(manager, task, 5)).rejects.toThrow();
    });

    it('rejects zero or negative target', async () => {
      await expect(service.setReviewRoundCount(manager, task, 0)).rejects.toThrow();
      await expect(service.setReviewRoundCount(manager, task, -1)).rejects.toThrow();
    });
  });

  describe('setCurrentDevAttempt', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
      await service.transitionTo(manager, task, LifecycleStepKey.Demo);
      await service.bounceFromDemo(manager, task, 'first bounce');
      await service.transitionTo(manager, task, LifecycleStepKey.Demo);
      await service.bounceFromDemo(manager, task, 'second bounce');
    });

    it('trims all attempts above the target and parks on DEMO', async () => {
      const result = await service.setCurrentDevAttempt(manager, task, 1);
      expect(result.previousAttempt).toBe(3);
      expect(result.newAttempt).toBe(1);
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(1);
      expect(refreshed.currentPhase).toBe(PhaseType.Demo);
      expect(refreshed.lifecycleStatus).toBe(LifecycleStepKey.Demo);
    });

    it('removes higher-attempt Development steps and PhaseAttempt rows', async () => {
      await service.setCurrentDevAttempt(manager, task, 1);
      const devAttempts = await manager.find(PhaseAttempt, {
        where: { taskId: task.id, phaseType: PhaseType.Development },
      });
      expect(devAttempts.every((a) => a.attemptNumber === 1)).toBe(true);
      const higherSteps = await manager.find(TaskLifecycleStep, {
        where: { taskId: task.id, phaseType: PhaseType.Development },
      });
      expect(higherSteps.every((s) => s.attemptNumber === 1)).toBe(true);
    });

    it('can trim to an intermediate value', async () => {
      const result = await service.setCurrentDevAttempt(manager, task, 2);
      expect(result.newAttempt).toBe(2);
      const refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(refreshed.currentDevAttempt).toBe(2);
      const attempts = await manager.find(PhaseAttempt, {
        where: { taskId: task.id, phaseType: PhaseType.Development },
      });
      expect(attempts.map((a) => a.attemptNumber).sort()).toEqual([1, 2]);
    });

    it('rejects target greater than current', async () => {
      await expect(service.setCurrentDevAttempt(manager, task, 5)).rejects.toThrow();
    });

    it('rejects zero or negative target', async () => {
      await expect(service.setCurrentDevAttempt(manager, task, 0)).rejects.toThrow();
      await expect(service.setCurrentDevAttempt(manager, task, -1)).rejects.toThrow();
    });
  });

  describe('assignee propagation', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
    });

    it('updates Task.assigneeId when transitioning to a step with an assignee', async () => {
      const alice = await manager.save(User, manager.create(User, {
        uuid: 'u-alice', email: 'alice@test.com', firstName: 'Alice', lastName: 'Smith',
      }));

      const devStep = await manager.findOneOrFail(TaskLifecycleStep, {
        where: { taskId: task.id, stepKey: LifecycleStepKey.Development, attemptNumber: 1 },
      });
      devStep.assigneeId = alice.id;
      await manager.save(TaskLifecycleStep, devStep);

      await service.transitionTo(manager, task, LifecycleStepKey.Development);

      const updated = await manager.findOneOrFail(Task, { where: { id: task.id } });
      expect(updated.assigneeId).toBe(alice.id);
    });
  });

  describe('computeCurrentStep', () => {
    beforeEach(async () => {
      await service.initializeLifecycle(manager, task);
    });

    it('returns the ACTIVE step when present', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.PrReview);
      const result = await service.computeCurrentStep(manager, task.id);
      expect(result).toEqual({ stepKey: LifecycleStepKey.PrReview, attemptNumber: 1 });
    });

    it('falls back to the latest DONE step when no step is ACTIVE', async () => {
      await service.transitionTo(manager, task, LifecycleStepKey.PendingDeployment);
      await service.markDeployed(manager, task, { version: 'v0', deployedAt: new Date() });
      const result = await service.computeCurrentStep(manager, task.id);
      expect(result).toEqual({ stepKey: LifecycleStepKey.Deployed, attemptNumber: 1 });
    });
  });
});
