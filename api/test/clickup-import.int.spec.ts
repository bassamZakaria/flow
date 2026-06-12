import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { ImportService, ImportContext } from '@/apps/import/import.service';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { DataSource } from 'typeorm';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';

// Imports may only bring projects/tasks/comments into the caller's existing
// workspace — users[] and workspaces[] payloads are refused by the service.
const fixture = {
  projects: [{ id: 'cu-proj', workspaceId: 'cu-ws', name: 'Imported Proj', key: 'IMP' }],
  tasks: [
    {
      id: 'cu-t1',
      projectId: 'cu-proj',
      title: 'Imported task 1',
      type: 'BUG',
      priority: 'HIGH',
    },
    {
      id: 'cu-t2',
      projectId: 'cu-proj',
      title: 'Imported task 2',
      type: 'TASK',
      priority: 'MEDIUM',
    },
  ],
};

function makeFile(obj: unknown): Express.Multer.File {
  const buffer = Buffer.from(JSON.stringify(obj), 'utf8');
  return {
    fieldname: 'file',
    originalname: 'clickup-export.json',
    encoding: '7bit',
    mimetype: 'application/json',
    size: buffer.length,
    buffer,
    stream: null as unknown as import('stream').Readable,
    destination: '',
    filename: '',
    path: '',
  };
}

describe('ClickUp Import (integration)', () => {
  let app: INestApplication;
  let imports: ImportService;
  let ds: DataSource;
  let ctx: ImportContext;

  beforeAll(async () => {
    app = await createTestApp();
    imports = app.get(ImportService);
    ds = app.get(DataSource);

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);
    const owner = await users.create({
      email: 'importer@cu.test',
      firstName: 'Import',
      lastName: 'Owner',
    });
    const ws = await workspaces.create({ name: 'Import Target WS', ownerUuid: owner.uuid });
    ctx = { workspaceId: ws.id, workspaceUuid: ws.uuid };
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects import without a workspace context', async () => {
    await expect(
      imports.importClickUp(makeFile(fixture), { workspaceId: 0, workspaceUuid: '00000000-0000-0000-0000-000000000000' }),
    ).rejects.toThrow(/workspace context/i);
  });

  it('rejects payloads that try to mint users or workspaces', async () => {
    await expect(
      imports.importClickUp(
        makeFile({ ...fixture, users: [{ id: 'cu-u1', email: 'one@cu.test' }] }),
        ctx,
      ),
    ).rejects.toThrow(/users\[\]/);
    await expect(
      imports.importClickUp(
        makeFile({ ...fixture, workspaces: [{ id: 'cu-ws', name: 'Smuggled WS', ownerId: 'cu-u1' }] }),
        ctx,
      ),
    ).rejects.toThrow(/workspaces\[\]/);
  });

  it('first import creates all rows in the caller workspace', async () => {
    const result = await imports.importClickUp(makeFile(fixture), ctx);
    expect(result.errors).toEqual([]);
    expect(result.counts.users.created).toBe(0);
    expect(result.counts.workspaces.created).toBe(0);
    expect(result.counts.projects.created).toBe(1);
    expect(result.counts.tasks.created).toBe(2);

    // DB side-effects: project pinned to the caller's workspace
    const imported = await ds
      .getRepository(Project)
      .findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-proj' });
    expect(imported.workspaceId).toBe(ctx.workspaceId);
    expect(await ds.getRepository(Task).count()).toBe(2);
  });

  it('re-import of the same file is idempotent (0 creates, all updates)', async () => {
    const result = await imports.importClickUp(makeFile(fixture), ctx);
    expect(result.errors).toEqual([]);
    expect(result.counts.projects.created).toBe(0);
    expect(result.counts.projects.updated).toBe(1);
    expect(result.counts.tasks.created).toBe(0);
    expect(result.counts.tasks.updated).toBe(2);

    // Row counts should not have grown
    expect(await ds.getRepository(Project).count({ where: { externalSource: 'clickup' } })).toBe(1);
    expect(await ds.getRepository(Task).count()).toBe(2);
  });

  it('re-import with field changes updates the existing row', async () => {
    const mutated = JSON.parse(JSON.stringify(fixture));
    mutated.tasks[0].title = 'Imported task 1 (renamed)';
    mutated.tasks[0].priority = 'URGENT';

    const result = await imports.importClickUp(makeFile(mutated), ctx);
    expect(result.errors).toEqual([]);
    expect(result.counts.tasks.updated).toBe(2);

    const updated = await ds.getRepository(Task).findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-t1' });
    expect(updated.title).toBe('Imported task 1 (renamed)');
    expect(updated.priority).toBe('URGENT');
  });
});
