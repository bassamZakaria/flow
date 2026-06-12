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

const BASE_CONFIG = { filters: {}, sort: { field: 'position', order: 'ASC' as const }, groupBy: '' as const };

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
  it('creates a shared saved view with viewType and config', async () => {
    const { project } = await seedProject('sv');
    const view = await savedViews.create(project.uuid, {
      name: 'My View',
      viewType: 'board',
      config: BASE_CONFIG,
      icon: 'sparkles',
      color: '#ff00aa',
    });
    expect(view.uuid).toBeTruthy();
    expect(view.name).toBe('My View');
    expect(view.viewType).toBe('board');
    expect(view.visibility).toBe('shared');
    expect(view.isPinned).toBe(true);
    expect(view.projectId).toBe(project.id);
    expect(JSON.parse(view.config)).toMatchObject({ filters: {}, groupBy: '' });
  });

  it('creates a private view owned by the caller', async () => {
    const { user, project } = await seedProject('svpriv');
    const view = await savedViews.create(project.uuid, {
      name: 'Mine',
      viewType: 'list',
      visibility: 'private',
    }, user.uuid);
    expect(view.visibility).toBe('private');
    expect(view.ownerId).toBe(user.id);
  });

  it('rejects creating a private view without a caller', async () => {
    const { project } = await seedProject('svprivfail');
    await expect(
      savedViews.create(project.uuid, { name: 'x', viewType: 'list', visibility: 'private' }),
    ).rejects.toThrow();
  });

  it('listVisibleForProject returns shared + own private only', async () => {
    const { user: u1, project } = await seedProject('svlist');
    const u2 = await users.create({ email: ue('svlist-other'), firstName: 'O', lastName: 'U' });

    await savedViews.create(project.uuid, { name: 'Shared', viewType: 'list' });
    await savedViews.create(project.uuid, { name: 'U1 private', viewType: 'list', visibility: 'private' }, u1.uuid);
    await savedViews.create(project.uuid, { name: 'U2 private', viewType: 'list', visibility: 'private' }, u2.uuid);

    const forU1 = await savedViews.listVisibleForProject(project.uuid, u1.uuid);
    expect(forU1.map((v) => v.name).sort()).toEqual(['Shared', 'U1 private']);

    const anon = await savedViews.listVisibleForProject(project.uuid);
    expect(anon.map((v) => v.name)).toEqual(['Shared']);
  });

  it('only one shared default per project', async () => {
    const { project } = await seedProject('svdef');
    const v1 = await savedViews.create(project.uuid, {
      name: 'First', viewType: 'list', isDefault: true,
    });
    const v2 = await savedViews.create(project.uuid, {
      name: 'Second', viewType: 'list', isDefault: true,
    });

    const list = await savedViews.listVisibleForProject(project.uuid);
    const defaults = list.filter((v) => v.isDefault);
    expect(defaults).toHaveLength(1);
    expect(defaults[0].uuid).toBe(v2.uuid);

    const reloadedV1 = await savedViews.findByUuid(v1.uuid);
    expect(reloadedV1.isDefault).toBe(false);
  });

  it('shared and private defaults do not conflict', async () => {
    const { user, project } = await seedProject('svdefmix');
    const sharedDefault = await savedViews.create(project.uuid, {
      name: 'SharedDefault', viewType: 'list', isDefault: true,
    });
    const privateDefault = await savedViews.create(project.uuid, {
      name: 'MyDefault', viewType: 'list', visibility: 'private', isDefault: true,
    }, user.uuid);

    const list = await savedViews.listVisibleForProject(project.uuid, user.uuid);
    const defaults = list.filter((v) => v.isDefault).map((v) => v.uuid).sort();
    expect(defaults).toEqual([sharedDefault.uuid, privateDefault.uuid].sort());
  });

  it('update changes name', async () => {
    const { user, project } = await seedProject('svup');
    const view = await savedViews.create(project.uuid, { name: 'N', viewType: 'list' });
    const updated = await savedViews.update(view.uuid, { name: 'Renamed' }, user.uuid, 'OWNER');
    expect(updated.name).toBe('Renamed');
  });

  it('update of a shared view is forbidden without owner/admin role', async () => {
    const { project } = await seedProject('svupforbid');
    const member = await users.create({ email: ue('svupforbid-member'), firstName: 'M', lastName: 'U' });
    const view = await savedViews.create(project.uuid, { name: 'N', viewType: 'list' });
    await expect(
      savedViews.update(view.uuid, { name: 'Hijacked' }, member.uuid, 'MEMBER'),
    ).rejects.toThrow(/your own saved views/i);
  });

  it('update viewType preserves filters/sort/groupBy but strips columns', async () => {
    const { user, project } = await seedProject('svtype');
    const view = await savedViews.create(project.uuid, {
      name: 'X',
      viewType: 'list',
      config: { ...BASE_CONFIG, columns: ['title', 'status'] },
    });
    const updated = await savedViews.update(view.uuid, { viewType: 'board' }, user.uuid, 'OWNER');
    expect(updated.viewType).toBe('board');
    expect(JSON.parse(updated.config).columns).toBeUndefined();
    expect(JSON.parse(updated.config).filters).toEqual({});
  });

  it('duplicate copies as private owned by caller', async () => {
    const { user, project } = await seedProject('svdup');
    const source = await savedViews.create(project.uuid, { name: 'Source', viewType: 'board' });
    const copy = await savedViews.duplicate(source.uuid, user.uuid);
    expect(copy.name).toBe('Source (copy)');
    expect(copy.visibility).toBe('private');
    expect(copy.ownerId).toBe(user.id);
    expect(copy.uuid).not.toBe(source.uuid);
  });

  it('reorder sets positions in given order', async () => {
    const { project } = await seedProject('svorder');
    const a = await savedViews.create(project.uuid, { name: 'A', viewType: 'list' });
    const b = await savedViews.create(project.uuid, { name: 'B', viewType: 'list' });
    const c = await savedViews.create(project.uuid, { name: 'C', viewType: 'list' });

    await savedViews.reorder(project.uuid, { orderedUuids: [c.uuid, a.uuid, b.uuid] });

    const list = await savedViews.listVisibleForProject(project.uuid);
    expect(list.map((v) => v.name)).toEqual(['C', 'A', 'B']);
  });

  it('removing default promotes next pinned view to default', async () => {
    const { user, project } = await seedProject('svpromote');
    const def = await savedViews.create(project.uuid, { name: 'Def', viewType: 'list', isDefault: true });
    const next = await savedViews.create(project.uuid, { name: 'Next', viewType: 'list' });
    await savedViews.remove(def.uuid, user.uuid, 'OWNER');
    const reloaded = await savedViews.findByUuid(next.uuid);
    expect(reloaded.isDefault).toBe(true);
  });

  it('findByUuid throws NotFound on unknown uuid', async () => {
    await expect(
      savedViews.findByUuid('00000000-0000-0000-0000-000000000000'),
    ).rejects.toThrow();
  });

  it('create rejects when project does not exist', async () => {
    await expect(
      savedViews.create('00000000-0000-0000-0000-000000000000', { name: 'X', viewType: 'list' }),
    ).rejects.toThrow();
  });

  it('listVisibleForProject returns empty array for a brand new project', async () => {
    const { project } = await seedProject('svempty');
    const list = await savedViews.listVisibleForProject(project.uuid);
    expect(list).toEqual([]);
  });
});

describe('SavedViews — workspace scope', () => {
  it('createForWorkspace creates a shared workspace-scoped view', async () => {
    const { ws } = await seedProject('svwkc');
    const view = await savedViews.createForWorkspace(ws.uuid, {
      name: 'Everything',
      viewType: 'list',
    });
    expect(view.scope).toBe('workspace');
    expect(view.workspaceId).toBeTruthy();
    expect(view.projectId ?? null).toBeNull();
  });

  it('workspace views are not returned by listVisibleForProject (and vice versa)', async () => {
    const { ws, project } = await seedProject('svwkiso');
    await savedViews.createForWorkspace(ws.uuid, { name: 'WS', viewType: 'list' });
    await savedViews.create(project.uuid, { name: 'Proj', viewType: 'list' });
    const projList = await savedViews.listVisibleForProject(project.uuid);
    expect(projList.map((v) => v.name)).toEqual(['Proj']);
    const wsList = await savedViews.listVisibleForWorkspace(ws.uuid);
    expect(wsList.map((v) => v.name)).toEqual(['WS']);
  });

  it('createForWorkspace rejects non-list view types in v1', async () => {
    const { ws } = await seedProject('svwkbad');
    await expect(
      savedViews.createForWorkspace(ws.uuid, { name: 'x', viewType: 'board' }),
    ).rejects.toThrow();
  });

  it('workspace shared default and project shared default do not collide', async () => {
    const { ws, project } = await seedProject('svwkdef');
    const wsDef = await savedViews.createForWorkspace(ws.uuid, {
      name: 'WS default', viewType: 'list', isDefault: true,
    });
    const projDef = await savedViews.create(project.uuid, {
      name: 'Proj default', viewType: 'list', isDefault: true,
    });
    expect(wsDef.isDefault).toBe(true);
    expect(projDef.isDefault).toBe(true);
  });
});
