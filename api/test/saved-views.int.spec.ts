import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { SavedViewsService } from '@/apps/saved-views/saved-views.service';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let savedViews: SavedViewsService;

let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

async function seedProject(prefix: string) {
  const user = await users.create({
    email: ue(prefix),
    firstName: prefix,
    lastName: 'User',
  });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: user.uuid });
  const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const defaultSpace = wsSpaces.items[0];
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: defaultSpace.uuid,
    name: `${prefix} Project`,
    key: prefix.toUpperCase().slice(0, 3) + counter,
  });
  return { user, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  savedViews = app.get(SavedViewsService);
});

afterAll(async () => {
  await app.close();
});

describe('SavedViews', () => {
  it('creates a saved view for a project', async () => {
    const { project } = await seedProject('sv');
    const view = await savedViews.create(project.uuid, {
      name: 'My View',
      filters: JSON.stringify({ status: 'TODO' }),
      icon: '🔍',
      color: '#ff00aa',
    });
    expect(view.uuid).toBeTruthy();
    expect(view.name).toBe('My View');
    expect(view.projectId).toBe(project.id);
  });

  it('lists saved views by project', async () => {
    const { project } = await seedProject('svlist');
    await savedViews.create(project.uuid, { name: 'A', filters: '{}' });
    await savedViews.create(project.uuid, { name: 'B', filters: '{}' });
    const list = await savedViews.listForProject(project.uuid);
    expect(list.length).toBe(2);
  });

  it('only one view per project can be the default', async () => {
    const { project } = await seedProject('svdef');
    const v1 = await savedViews.create(project.uuid, {
      name: 'First',
      filters: '{}',
      isDefault: true,
    });
    const v2 = await savedViews.create(project.uuid, {
      name: 'Second',
      filters: '{}',
      isDefault: true,
    });

    const list = await savedViews.listForProject(project.uuid);
    const defaults = list.filter((v) => v.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].uuid).toBe(v2.uuid);

    const reloadedV1 = await savedViews.findByUuid(v1.uuid);
    expect(reloadedV1.isDefault).toBe(false);
  });

  it('updates a saved view', async () => {
    const { project } = await seedProject('svup');
    const view = await savedViews.create(project.uuid, { name: 'N', filters: '{}' });
    const updated = await savedViews.update(view.uuid, { name: 'Renamed' });
    expect(updated.name).toBe('Renamed');
  });

  it('removes a saved view', async () => {
    const { project } = await seedProject('svdel');
    const view = await savedViews.create(project.uuid, { name: 'X', filters: '{}' });
    await savedViews.remove(view.uuid);
    await expect(savedViews.findByUuid(view.uuid)).rejects.toThrow();
  });

  it('findByUuid throws NotFound on unknown uuid', async () => {
    await expect(
      savedViews.findByUuid('00000000-0000-0000-0000-000000000000'),
    ).rejects.toThrow();
  });

  it('create rejects when project does not exist', async () => {
    await expect(
      savedViews.create('00000000-0000-0000-0000-000000000000', {
        name: 'X',
        filters: '{}',
      }),
    ).rejects.toThrow();
  });

  it('listForProject returns empty array for a brand new project', async () => {
    const { project } = await seedProject('svempty');
    expect(await savedViews.listForProject(project.uuid)).toEqual([]);
  });
});
