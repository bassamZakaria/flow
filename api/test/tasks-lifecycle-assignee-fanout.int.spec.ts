import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let spaces: SpacesService;
let projects: ProjectsService;
let tasks: TasksService;
let ds: DataSource;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seedProject(prefix: string) {
  const user = await users.create({ email: ue(prefix), firstName: prefix, lastName: 'User' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: wsSpaces.items[0].uuid,
    name: `${prefix} Project`,
    key: prefix.toUpperCase().slice(0, 3) + (counter % 100),
  });
  return { user, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  spaces = app.get(SpacesService);
  projects = app.get(ProjectsService);
  tasks = app.get(TasksService);
  ds = app.get(DataSource);
});

afterAll(async () => {
  await app.close();
});

describe('Task-level assignees are derived from lifecycle steps', () => {
  it('create with assigneeUuid fans out to non-pending steps and task.assigneeId mirrors the active step', async () => {
    const { ws, project } = await seedProject('fan');
    const alice = await users.create({ email: ue('a'), firstName: 'Alice', lastName: 'X' });
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: alice.id, role: WorkspaceRole.Member }));

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 't',
      assigneeUuid: alice.uuid,
    });

    const fresh = await ds.getRepository(Task).findOneOrFail({ where: { id: task.id } });
    expect(fresh.assigneeId).toBe(alice.id);
    expect(fresh.allAssigneeIds).toContain(String(alice.id));

    const steps = await ds.getRepository(TaskLifecycleStep).find({
      where: { taskId: task.id },
      relations: { workflowStep: true },
    });
    const nonPending = steps.filter((s) => s.workflowStep.behaviorKind !== WorkflowStepBehavior.Gate);
    expect(nonPending.length).toBeGreaterThan(0);
    for (const s of nonPending) {
      expect(s.assigneeIds ?? []).toContain(String(alice.id));
    }
  });

  it('changing a step assignee updates task.assigneeId via sync', async () => {
    const { ws, project } = await seedProject('sync');
    const alice = await users.create({ email: ue('a'), firstName: 'Alice', lastName: 'X' });
    const bob = await users.create({ email: ue('b'), firstName: 'Bob', lastName: 'X' });
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: alice.id, role: WorkspaceRole.Member }));
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: bob.id, role: WorkspaceRole.Member }));

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 't',
      assigneeUuid: alice.uuid,
    });

    const allSteps = await ds.getRepository(TaskLifecycleStep).find({ where: { taskId: task.id } });
    const aliceStep = allSteps.find((s) => (s.assigneeIds ?? []).includes(String(alice.id)));
    expect(aliceStep).toBeDefined();
    await tasks.updateLifecycleStep(aliceStep!.uuid, { assigneeUuids: [bob.uuid] });

    const fresh = await ds.getRepository(Task).findOneOrFail({ where: { id: task.id } });
    expect(fresh.allAssigneeIds).toContain(String(bob.id));
  });

  it('updateLifecycleStep accepts multiple assignees', async () => {
    const { ws, project } = await seedProject('multi');
    const alice = await users.create({ email: ue('a'), firstName: 'Alice', lastName: 'X' });
    const bob = await users.create({ email: ue('b'), firstName: 'Bob', lastName: 'X' });
    const carol = await users.create({ email: ue('c'), firstName: 'Carol', lastName: 'X' });
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: alice.id, role: WorkspaceRole.Member }));
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: bob.id, role: WorkspaceRole.Member }));
    await ds.manager.save(WorkspaceMember, ds.manager.create(WorkspaceMember, { workspaceId: ws.id, userId: carol.id, role: WorkspaceRole.Member }));

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 't',
      assigneeUuid: alice.uuid,
    });

    const allSteps = await ds.getRepository(TaskLifecycleStep).find({ where: { taskId: task.id } });
    const target = allSteps.find((s) => (s.assigneeIds ?? []).length > 0);
    expect(target).toBeDefined();

    await tasks.updateLifecycleStep(target!.uuid, { assigneeUuids: [bob.uuid, carol.uuid] });

    const updated = await ds.getRepository(TaskLifecycleStep).findOneOrFail({ where: { id: target!.id } });
    expect(updated.assigneeIds).toEqual([String(bob.id), String(carol.id)]);

    const fresh = await ds.getRepository(Task).findOneOrFail({ where: { id: task.id } });
    expect(fresh.allAssigneeIds).toEqual(expect.arrayContaining([String(bob.id), String(carol.id)]));
  });
});
