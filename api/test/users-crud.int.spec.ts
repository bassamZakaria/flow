import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';

let app: INestApplication;
let users: UsersService;
let counter = 0;
const ue = (p: string) => `${p}-${++counter}@test.local`;

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
});

afterAll(async () => {
  await app.close();
});

describe('Users (GET/PATCH/DELETE)', () => {
  it('findByUuid returns the created user', async () => {
    const created = await users.create({
      email: ue('getme'),
      firstName: 'First',
      lastName: 'Last',
    });
    const found = await users.findByUuid(created.uuid);
    expect(found.email).toBe(created.email);
  });

  it('findByUuid throws NotFound for unknown uuid', async () => {
    await expect(
      users.findByUuid('00000000-0000-0000-0000-000000000000'),
    ).rejects.toThrow();
  });

  it('findAll paginates results', async () => {
    for (let i = 0; i < 3; i++) {
      await users.create({ email: ue('page'), firstName: 'P', lastName: `${i}` });
    }
    const result = await users.findAll({
      page: 1,
      pageSize: 2,
      skip: 0,
      take: 2,
    } as Parameters<UsersService['findAll']>[0]);
    expect(result.items.length).toBeLessThanOrEqual(2);
    expect(result.meta.total).toBeGreaterThanOrEqual(3);
  });

  it('findAll supports search by q', async () => {
    const email = ue('needle');
    await users.create({ email, firstName: 'Needle', lastName: 'Search' });
    const result = await users.findAll({
      q: 'Needle',
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<UsersService['findAll']>[0]);
    expect(result.items.some((i) => i.email === email)).toBe(true);
  });

  it('update changes firstName', async () => {
    const u = await users.create({ email: ue('patch'), firstName: 'Old', lastName: 'Name' });
    const updated = await users.update(u.uuid, { firstName: 'NewName' });
    expect(updated.firstName).toBe('NewName');
  });

  it('remove deletes a user', async () => {
    const u = await users.create({ email: ue('del'), firstName: 'Del', lastName: 'Me' });
    await users.remove(u.uuid);
    await expect(users.findByUuid(u.uuid)).rejects.toThrow();
  });
});
