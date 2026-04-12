import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { ImportService } from '@/apps/import/import.service';
import { DataSource } from 'typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { Label } from '@/data-service/entities/label/label.entity';

const fixture = {
  users: [
    { id: 'cu-u1', email: 'one@cu.test', firstName: 'One', lastName: 'Person' },
    { id: 'cu-u2', email: 'two@cu.test', firstName: 'Two', lastName: 'Person' },
  ],
  workspaces: [{ id: 'cu-ws', name: 'Imported WS', ownerId: 'cu-u1' }],
  projects: [{ id: 'cu-proj', workspaceId: 'cu-ws', name: 'Imported Proj', key: 'IMP' }],
  labels: [{ id: 'cu-lab', workspaceId: 'cu-ws', name: 'frontend', color: '#3B82F6' }],
  tasks: [
    {
      id: 'cu-t1',
      projectId: 'cu-proj',
      title: 'Imported task 1',
      type: 'BUG',
      priority: 'HIGH',
      creatorId: 'cu-u1',
      labelIds: ['cu-lab'],
    },
    {
      id: 'cu-t2',
      projectId: 'cu-proj',
      title: 'Imported task 2',
      type: 'TASK',
      priority: 'MEDIUM',
      creatorId: 'cu-u2',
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

  beforeAll(async () => {
    app = await createTestApp();
    imports = app.get(ImportService);
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('first import creates all rows', async () => {
    const result = await imports.importClickUp(makeFile(fixture));
    expect(result.errors).toEqual([]);
    expect(result.counts.users.created).toBe(2);
    expect(result.counts.workspaces.created).toBe(1);
    expect(result.counts.projects.created).toBe(1);
    expect(result.counts.labels.created).toBe(1);
    expect(result.counts.tasks.created).toBe(2);

    // DB side-effects
    expect(await ds.getRepository(User).count()).toBe(2);
    expect(await ds.getRepository(Workspace).count()).toBe(1);
    expect(await ds.getRepository(Project).count()).toBe(1);
    expect(await ds.getRepository(Label).count()).toBe(1);
    expect(await ds.getRepository(Task).count()).toBe(2);
  });

  it('re-import of the same file is idempotent (0 creates, all updates)', async () => {
    const result = await imports.importClickUp(makeFile(fixture));
    expect(result.errors).toEqual([]);
    expect(result.counts.users.created).toBe(0);
    expect(result.counts.users.updated).toBe(2);
    expect(result.counts.workspaces.created).toBe(0);
    expect(result.counts.workspaces.updated).toBe(1);
    expect(result.counts.projects.created).toBe(0);
    expect(result.counts.projects.updated).toBe(1);
    expect(result.counts.tasks.created).toBe(0);
    expect(result.counts.tasks.updated).toBe(2);

    // Row counts should not have grown
    expect(await ds.getRepository(User).count()).toBe(2);
    expect(await ds.getRepository(Task).count()).toBe(2);
  });

  it('re-import with field changes updates the existing row', async () => {
    const mutated = JSON.parse(JSON.stringify(fixture));
    mutated.tasks[0].title = 'Imported task 1 (renamed)';
    mutated.tasks[0].priority = 'URGENT';

    const result = await imports.importClickUp(makeFile(mutated));
    expect(result.errors).toEqual([]);
    expect(result.counts.tasks.updated).toBe(2);

    const updated = await ds.getRepository(Task).findOneByOrFail({ externalSource: 'clickup', externalId: 'cu-t1' });
    expect(updated.title).toBe('Imported task 1 (renamed)');
    expect(updated.priority).toBe('URGENT');
  });
});
