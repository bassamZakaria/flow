import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken, getDataSourceToken } from '@nestjs/typeorm';
import { TasksService } from './tasks.service';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { TaskAttachment } from '@/data-service/entities/task/task-attachment.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { TaskChecklist } from '@/data-service/entities/task/task-checklist.entity';
import { ChecklistItem } from '@/data-service/entities/task/checklist-item.entity';
import { TaskRelationship } from '@/data-service/entities/task/task-relationship.entity';
import { TaskWatcher } from '@/data-service/entities/task/task-watcher.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { TaskLifecycleService } from './task-lifecycle.service';
import { LifecycleAssigneeSyncService } from './lifecycle-assignee-sync.service';
import { ProjectsService } from '../projects/projects.service';
import { UsersService } from '../users/users.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import { WorkspaceMemberGuard } from '../users/workspace-member.guard';
import { AllowlistsService } from '../allowlists/allowlists.service';
import { PermissionsService } from '../permissions/permissions.service';

const mockRepo = () => ({ findOne: jest.fn(), find: jest.fn(), save: jest.fn(), delete: jest.fn(), create: jest.fn(), createQueryBuilder: jest.fn() });
const mockService = () => ({});

describe('TasksService', () => {
  let service: TasksService;

  beforeEach(async () => {
    const stubTask: Partial<Task> = { id: 1, uuid: 'task-uuid', title: 'T', assigneeId: null, overallStatus: 'TODO' as any };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: getRepositoryToken(Task), useValue: { ...mockRepo(), findOne: jest.fn().mockResolvedValue(stubTask) } },
        { provide: getRepositoryToken(TaskComment), useValue: mockRepo() },
        { provide: getRepositoryToken(TaskAttachment), useValue: mockRepo() },
        { provide: getRepositoryToken(TaskDependency), useValue: mockRepo() },
        { provide: getRepositoryToken(TaskChecklist), useValue: mockRepo() },
        { provide: getRepositoryToken(ChecklistItem), useValue: mockRepo() },
        { provide: getRepositoryToken(TaskRelationship), useValue: mockRepo() },
        { provide: getRepositoryToken(TaskWatcher), useValue: mockRepo() },
        { provide: getRepositoryToken(TimeEntry), useValue: mockRepo() },
        { provide: getDataSourceToken(), useValue: { transaction: jest.fn(), manager: {}, getRepository: jest.fn() } },
        { provide: ProjectsService, useValue: mockService() },
        { provide: UsersService, useValue: mockService() },
        { provide: TaskLifecycleService, useValue: mockService() },
        { provide: ActivityService, useValue: mockService() },
        { provide: NotificationsService, useValue: mockService() },
        { provide: LifecycleAssigneeSyncService, useValue: mockService() },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: WorkspaceMemberGuard, useValue: { assertAllMembers: jest.fn().mockResolvedValue([]) } },
        { provide: AllowlistsService, useValue: { hiddenProjectIds: jest.fn().mockResolvedValue([]), hiddenProjectIdsFor: jest.fn().mockResolvedValue([]) } },
        { provide: PermissionsService, useValue: { canByWorkspaceId: jest.fn().mockResolvedValue(true) } },
      ],
    }).compile();

    service = module.get(TasksService);
  });

  it('rejects PATCH /tasks with assigneeUuid', async () => {
    await expect(
      service.update('task-uuid', { assigneeUuid: 'some-uuid' } as any),
    ).rejects.toThrow(/lifecycle/i);
  });

  it('rejects PATCH /tasks with estimatedMinutes', async () => {
    await expect(
      service.update('task-uuid', { estimatedMinutes: 60 } as any),
    ).rejects.toThrow(/lifecycle/i);
  });

  it('rejects PATCH /tasks with assigneeUuids', async () => {
    await expect(
      service.update('task-uuid', { assigneeUuids: ['u1'] } as any),
    ).rejects.toThrow(/lifecycle/i);
  });

  it('returns empty derivedAssignees for an Epic with no children', async () => {
    const stub = { id: 1, uuid: 'task-uuid', type: 'EPIC', allAssigneeIds: null } as any;
    const repo: any = (service as any).taskRepo;
    repo.findOne = jest.fn().mockResolvedValue(stub);
    repo.find = jest.fn().mockResolvedValue([]);
    const result = await service.getDerivedAssignees('task-uuid');
    expect(result).toEqual([]);
  });

  it('rejects POST /tasks with assignee fields when type is EPIC', async () => {
    await expect(
      service.create({
        projectUuid: 'proj-uuid',
        title: 'E',
        type: 'EPIC' as any,
        assigneeUuid: 'user-1',
      } as any),
    ).rejects.toThrow(/epic/i);
  });
});
