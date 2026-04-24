import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager } from 'typeorm';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Folder } from '@/data-service/entities/folder.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import {
  LifecycleStepKey,
  LifecycleStepStatus,
  PhaseType,
} from '@/common/enums/domain.enums';

describe('LifecycleAssigneeSyncService', () => {
  let service: LifecycleAssigneeSyncService;
  let dataSource: DataSource;
  let manager: EntityManager;

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'sqlite',
      database: ':memory:',
      synchronize: true,
      entities: [Workspace, Space, Folder, Project, Board, BoardColumn, User, Task, TaskLifecycleStep],
    });
    await dataSource.initialize();

    const module: TestingModule = await Test.createTestingModule({
      providers: [LifecycleAssigneeSyncService],
    }).compile();

    service = module.get(LifecycleAssigneeSyncService);
  });

  afterAll(async () => {
    await dataSource.destroy();
  });

  let projectId: number;

  beforeEach(async () => {
    await dataSource.synchronize(true);
    manager = dataSource.manager;

    const user = await manager.save(User, manager.create(User, {
      email: 'owner@x.io', firstName: 'Owner', lastName: 'X',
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
    projectId = project.id;
  });

  async function makeUser(firstName: string): Promise<User> {
    return manager.save(User, manager.create(User, {
      firstName, lastName: 'X', email: `${firstName}@x.io`,
    } as Partial<User>));
  }

  async function makeTask(assigneeId: number | null = null): Promise<Task> {
    return manager.save(Task, manager.create(Task, {
      projectId, taskNumber: Math.floor(Math.random() * 100000),
      title: 't', assigneeId,
    } as Partial<Task>));
  }

  async function makeStep(
    taskId: number,
    stepKey: LifecycleStepKey,
    status: LifecycleStepStatus,
    position: number,
    assigneeId: number | null = null,
    estimatedMinutes: number | null = null,
  ): Promise<TaskLifecycleStep> {
    return manager.save(TaskLifecycleStep, manager.create(TaskLifecycleStep, {
      taskId, stepKey, phaseType: PhaseType.Development, attemptNumber: 1,
      status, position, assigneeId, estimatedMinutes,
    }));
  }

  it('sets Task.assigneeId to the active step assignee', async () => {
    const alice = await makeUser('alice');
    const bob = await makeUser('bob');
    const task = await makeTask();
    await makeStep(task.id, LifecycleStepKey.Design, LifecycleStepStatus.Done, 0, alice.id);
    await makeStep(task.id, LifecycleStepKey.Development, LifecycleStepStatus.Active, 1, bob.id);

    await service.syncTaskFromSteps(manager, task.id);

    const updated = await manager.findOneOrFail(Task, { where: { id: task.id } });
    expect(updated.assigneeId).toBe(bob.id);
  });

  it('computes allAssigneeIds as deduped union, excluding pending steps', async () => {
    const alice = await makeUser('alice2');
    const bob = await makeUser('bob2');
    const task = await makeTask();
    await makeStep(task.id, LifecycleStepKey.Design, LifecycleStepStatus.Done, 0, alice.id);
    await makeStep(task.id, LifecycleStepKey.Development, LifecycleStepStatus.Active, 1, bob.id);
    await makeStep(task.id, LifecycleStepKey.PrReview, LifecycleStepStatus.Todo, 2, alice.id);
    const carol = await makeUser('carol2');
    await makeStep(task.id, LifecycleStepKey.PendingDeployment, LifecycleStepStatus.Todo, 3, carol.id);

    await service.syncTaskFromSteps(manager, task.id);

    const updated = await manager.findOneOrFail(Task, { where: { id: task.id } });
    const ids = (updated.allAssigneeIds ?? []).map(Number).sort();
    expect(ids).toEqual([alice.id, bob.id].sort());
  });

  it('sums estimatedTotalMinutes across non-pending steps only', async () => {
    const task = await makeTask();
    await makeStep(task.id, LifecycleStepKey.Design, LifecycleStepStatus.Done, 0, null, 30);
    await makeStep(task.id, LifecycleStepKey.Development, LifecycleStepStatus.Active, 1, null, 120);
    await makeStep(task.id, LifecycleStepKey.PendingDeployment, LifecycleStepStatus.Todo, 2, null, 999);

    await service.syncTaskFromSteps(manager, task.id);

    const updated = await manager.findOneOrFail(Task, { where: { id: task.id } });
    expect(updated.estimatedTotalMinutes).toBe(150);
  });
});
