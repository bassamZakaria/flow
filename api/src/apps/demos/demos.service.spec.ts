import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { DemosService } from './demos.service';
import { DemoSession } from '@/data-service/entities/demo/demo-session.entity';
import { DemoSessionTask } from '@/data-service/entities/demo/demo-session-task.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { ActivityService } from '@/apps/activity/activity.service';

type AnyRepo = Repository<any>;

function mockRepo(): AnyRepo {
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn(),
    delete: jest.fn(),
    softDelete: jest.fn(),
    create: jest.fn(),
    createQueryBuilder: jest.fn(),
  } as unknown as AnyRepo;
}

function makeManager(): jest.Mocked<EntityManager> {
  let nextId = 1;
  return {
    findOne: jest.fn(),
    find: jest.fn(),
    save: jest.fn().mockImplementation(async (_entity, data: any) => {
      if (Array.isArray(data)) return data;
      return { ...data, id: data.id ?? nextId++, uuid: data.uuid ?? `uuid-${nextId}` };
    }),
    create: jest.fn().mockImplementation((_entity, data) => ({ ...data })),
    delete: jest.fn().mockResolvedValue({ affected: 1 }),
    softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
  } as unknown as jest.Mocked<EntityManager>;
}

describe('DemosService', () => {
  let service: DemosService;
  let dataSource: DataSource;
  let activityService: jest.Mocked<ActivityService>;
  let manager: jest.Mocked<EntityManager>;

  beforeEach(() => {
    manager = makeManager();
    dataSource = {
      transaction: jest.fn().mockImplementation((cb: (m: EntityManager) => Promise<unknown>) => cb(manager)),
    } as unknown as DataSource;

    activityService = {
      log: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<ActivityService>;

    service = new DemosService(
      mockRepo() as unknown as Repository<DemoSession>,
      mockRepo() as unknown as Repository<DemoSessionTask>,
      mockRepo() as unknown as Repository<Project>,
      mockRepo() as unknown as Repository<Task>,
      mockRepo() as unknown as Repository<User>,
      dataSource,
      activityService,
      { hiddenProjectIdsFor: jest.fn().mockResolvedValue([]) } as unknown as AllowlistsService,
    );
  });

  // -- concludeSession validation guards ----------------------------------

  it('rejects an empty tasks array', async () => {
    await expect(
      service.concludeSession({
        projectUuid: 'p',
        title: 't',
        totalDurationMinutes: 30,
        concludedByUuid: 'u',
        tasks: [],
      }),
    ).rejects.toThrow();
  });

  it('rejects duplicate task uuids', async () => {
    await expect(
      service.concludeSession({
        projectUuid: 'p',
        title: 't',
        totalDurationMinutes: 30,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }, { taskUuid: 'a' }],
      }),
    ).rejects.toThrow(/Duplicate task/);
  });

  it('rejects when project not found', async () => {
    (manager.findOne as jest.Mock).mockImplementation(async (entity: any) => {
      if (entity === Project) return null;
      return null;
    });

    await expect(
      service.concludeSession({
        projectUuid: 'unknown',
        title: 't',
        totalDurationMinutes: 30,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }],
      }),
    ).rejects.toThrow();
  });

  it('rejects tasks belonging to a different project', async () => {
    (manager.findOne as jest.Mock).mockImplementation(async (entity: any) => {
      if (entity === Project) return { id: 5, uuid: 'p1' };
      if (entity === User) return { id: 9, uuid: 'u' };
      return null;
    });
    (manager.find as jest.Mock).mockResolvedValue([
      { id: 1, uuid: 'a', projectId: 5, title: 'A' },
      { id: 2, uuid: 'b', projectId: 99, title: 'B' },
    ]);

    await expect(
      service.concludeSession({
        projectUuid: 'p1',
        title: 't',
        totalDurationMinutes: 60,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }, { taskUuid: 'b' }],
      }),
    ).rejects.toThrow(/All tasks must belong/);
  });

  it('rejects when one or more tasks not found', async () => {
    (manager.findOne as jest.Mock).mockImplementation(async (entity: any) => {
      if (entity === Project) return { id: 5, uuid: 'p1' };
      if (entity === User) return { id: 9, uuid: 'u' };
      return null;
    });
    (manager.find as jest.Mock).mockResolvedValue([
      { id: 1, uuid: 'a', projectId: 5, title: 'A' },
    ]);

    await expect(
      service.concludeSession({
        projectUuid: 'p1',
        title: 't',
        totalDurationMinutes: 60,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }, { taskUuid: 'missing' }],
      }),
    ).rejects.toThrow(/not found/);
  });

  // -- happy paths --------------------------------------------------------

  describe('happy path', () => {
    beforeEach(() => {
      (manager.findOne as jest.Mock).mockImplementation(async (entity: any) => {
        if (entity === Project) return { id: 5, uuid: 'p1', name: 'Proj' };
        if (entity === User) return { id: 9, uuid: 'u', firstName: 'A', lastName: 'B' };
        return null;
      });
    });

    it('splits durations evenly when no overrides are provided', async () => {
      (manager.find as jest.Mock).mockResolvedValue([
        { id: 1, uuid: 'a', projectId: 5, title: 'A' },
        { id: 2, uuid: 'b', projectId: 5, title: 'B' },
        { id: 3, uuid: 'c', projectId: 5, title: 'C' },
      ]);

      const detail = await service.concludeSession({
        projectUuid: 'p1',
        title: 'Sprint demo',
        totalDurationMinutes: 100,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }, { taskUuid: 'b' }, { taskUuid: 'c' }],
      });

      expect(detail.tasks.map((t) => t.durationMinutes)).toEqual([33, 33, 34]);
    });

    it('preserves user-provided overrides', async () => {
      (manager.find as jest.Mock).mockResolvedValue([
        { id: 1, uuid: 'a', projectId: 5, title: 'A' },
        { id: 2, uuid: 'b', projectId: 5, title: 'B' },
        { id: 3, uuid: 'c', projectId: 5, title: 'C' },
      ]);

      const detail = await service.concludeSession({
        projectUuid: 'p1',
        title: 'Sprint demo',
        totalDurationMinutes: 60,
        concludedByUuid: 'u',
        tasks: [
          { taskUuid: 'a', durationMinutes: 10 },
          { taskUuid: 'b' },
          { taskUuid: 'c', durationMinutes: 25 },
        ],
      });

      expect(detail.tasks[0].durationMinutes).toBe(10);
      expect(detail.tasks[2].durationMinutes).toBe(25);
      expect(detail.tasks[1].durationMinutes).toBeGreaterThanOrEqual(1);
    });

    it('only creates a TaskComment for tasks with non-empty notes', async () => {
      (manager.find as jest.Mock).mockResolvedValue([
        { id: 1, uuid: 'a', projectId: 5, title: 'A' },
        { id: 2, uuid: 'b', projectId: 5, title: 'B' },
      ]);

      await service.concludeSession({
        projectUuid: 'p1',
        title: 'Sprint demo',
        totalDurationMinutes: 20,
        concludedByUuid: 'u',
        tasks: [
          { taskUuid: 'a', note: 'Looks good' },
          { taskUuid: 'b', note: '   ' },
        ],
      });

      const saveCalls = (manager.save as jest.Mock).mock.calls;
      const taskCommentSaves = saveCalls.filter((args) => args[0] === TaskComment);
      expect(taskCommentSaves).toHaveLength(1);
      expect(taskCommentSaves[0][1].content).toBe('Looks good');
    });

    it('writes one activity row per task', async () => {
      (manager.find as jest.Mock).mockResolvedValue([
        { id: 1, uuid: 'a', projectId: 5, title: 'A' },
        { id: 2, uuid: 'b', projectId: 5, title: 'B' },
      ]);

      await service.concludeSession({
        projectUuid: 'p1',
        title: 'Sprint demo',
        totalDurationMinutes: 30,
        concludedByUuid: 'u',
        tasks: [{ taskUuid: 'a' }, { taskUuid: 'b' }],
      });

      expect(activityService.log).toHaveBeenCalledTimes(2);
      const firstCallArgs = (activityService.log.mock.calls[0] as any[])[0];
      expect(firstCallArgs.entityType).toBe('task');
      expect(firstCallArgs.actorId).toBe(9);
      expect(String(firstCallArgs.newValue)).toMatch(/Demoed in: Sprint demo/);
    });
  });

  // -- remove --------------------------------------------------------------

  it('remove deletes time entries, soft-deletes comments, and deletes the session', async () => {
    (manager.findOne as jest.Mock).mockImplementation(async (entity: any) => {
      if (entity === DemoSession) {
        return {
          id: 7,
          uuid: 'sess-uuid',
          title: 'Old demo',
          projectId: 5,
          project: { id: 5, uuid: 'p1', name: 'Proj' },
        };
      }
      return null;
    });
    (manager.find as jest.Mock).mockResolvedValue([
      { id: 1, demoSessionId: 7, taskId: 11, timeEntryId: 100, taskCommentId: 200 },
      { id: 2, demoSessionId: 7, taskId: 12, timeEntryId: 101, taskCommentId: null },
    ]);

    await service.remove('sess-uuid');

    const deleteCalls = (manager.delete as jest.Mock).mock.calls;
    const softDeleteCalls = (manager.softDelete as jest.Mock).mock.calls;

    expect(deleteCalls.some((args) => args[0] === TimeEntry)).toBe(true);
    expect(softDeleteCalls.some((args) => args[0] === TaskComment)).toBe(true);
    expect(deleteCalls.some((args) => args[0] === DemoSession)).toBe(true);
    expect(activityService.log).toHaveBeenCalledTimes(2);
  });
});
