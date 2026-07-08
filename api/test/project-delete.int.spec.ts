import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';

/**
 * Proper delete for projects: a soft-deleted project must (1) leave Trash,
 * (2) hide its tasks from workspace-wide listings even though the tasks are not
 * themselves soft-deleted, and (3) restore cleanly. Mirrors the task
 * trash/restore behaviour.
 */
describe('Project soft-delete + restore', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let spaces: SpacesService;
  let projects: ProjectsService;
  let tasks: TasksService;

  let ownerUuid: string;
  let workspaceUuid: string;
  let projectUuid: string;

  const listDto = { skip: 0, take: 50, page: 1, pageSize: 50 };

  beforeAll(async () => {
    app = await createTestApp();
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    spaces = app.get(SpacesService);
    projects = app.get(ProjectsService);
    tasks = app.get(TasksService);

    const owner = await users.create({
      email: 'pdel-owner@test.local',
      firstName: 'Del',
      lastName: 'Owner',
    });
    ownerUuid = owner.uuid;

    const ws = await workspaces.create({
      name: 'PDEL WS',
      ownerUuid,
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    const space = await spaces.create({
      workspaceUuid,
      name: 'PDEL Space',
    } as Parameters<SpacesService['create']>[0]);

    const project = await projects.create({
      workspaceUuid,
      spaceUuid: space.uuid,
      name: 'Doomed Project',
      key: 'DOOM',
      createdByUuid: ownerUuid,
    } as Parameters<ProjectsService['create']>[0]);
    projectUuid = project.uuid;

    await tasks.create({
      projectUuid,
      title: 'A task in the doomed project',
      creatorUuid: ownerUuid,
    } as Parameters<TasksService['create']>[0]);
  });

  afterAll(async () => {
    await app.close();
  });

  it('lists the project and its task before deletion', async () => {
    const projRes = await projects.findAllForWorkspace(workspaceUuid, listDto, {
      email: 'pdel-owner@test.local',
      role: 'OWNER',
    });
    expect(projRes.items.find((p) => p.uuid === projectUuid)).toBeDefined();

    const taskRes = await tasks.listForWorkspace(
      workspaceUuid,
      listDto as Parameters<TasksService['listForWorkspace']>[1],
    );
    expect(taskRes.items.some((t) => t.title === 'A task in the doomed project')).toBe(true);
  });

  it('soft-deletes the project: it leaves the active list and its task leaves workspace listings', async () => {
    await projects.remove(projectUuid);

    const projRes = await projects.findAllForWorkspace(workspaceUuid, listDto, {
      email: 'pdel-owner@test.local',
      role: 'OWNER',
    });
    expect(projRes.items.find((p) => p.uuid === projectUuid)).toBeUndefined();

    const taskRes = await tasks.listForWorkspace(
      workspaceUuid,
      listDto as Parameters<TasksService['listForWorkspace']>[1],
    );
    expect(taskRes.items.some((t) => t.title === 'A task in the doomed project')).toBe(false);
  });

  it('shows the deleted project in trash', async () => {
    const trash = await projects.listTrash(workspaceUuid);
    expect(trash.find((p) => p.uuid === projectUuid)).toBeDefined();
  });

  it('restores the project: it returns to listings and its task reappears', async () => {
    await projects.restore(projectUuid);

    const projRes = await projects.findAllForWorkspace(workspaceUuid, listDto, {
      email: 'pdel-owner@test.local',
      role: 'OWNER',
    });
    expect(projRes.items.find((p) => p.uuid === projectUuid)).toBeDefined();

    const taskRes = await tasks.listForWorkspace(
      workspaceUuid,
      listDto as Parameters<TasksService['listForWorkspace']>[1],
    );
    expect(taskRes.items.some((t) => t.title === 'A task in the doomed project')).toBe(true);
  });

  it('rejects restoring a project that is not deleted', async () => {
    await expect(projects.restore(projectUuid)).rejects.toBeDefined();
  });
});
