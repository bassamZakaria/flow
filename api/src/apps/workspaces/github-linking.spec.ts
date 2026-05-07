import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from '../../../test/helpers/test-app';
import { WorkspacesService } from './workspaces.service';
import { UsersService } from '../users/users.service';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let ds: DataSource;
let workspaces: WorkspacesService;
let users: UsersService;

beforeAll(async () => {
  app = await createTestApp();
  ds = app.get(DataSource);
  workspaces = app.get(WorkspacesService);
  users = app.get(UsersService);
});

afterAll(async () => {
  await app.close();
});

describe('GitHub linking — UsersService.applyGithubLogin', () => {
  it('lowercases the login on save', async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const user = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `a-${u}@x.test`, firstName: 'A', lastName: 'A' }),
    );
    await users.applyGithubLogin(user, 'BassamZ');
    await ds.manager.save(User, user);
    const reloaded = await users.findByUuid(user.uuid);
    expect(reloaded.githubLogin).toBe('bassamz');
  });

  it('clears the login when given null or empty', async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const user = await ds.manager.save(
      User,
      ds.manager.create(User, {
        email: `b-${u}@x.test`,
        firstName: 'B',
        lastName: 'B',
        githubLogin: 'someone',
      }),
    );
    await users.applyGithubLogin(user, null);
    await ds.manager.save(User, user);
    expect((await users.findByUuid(user.uuid)).githubLogin).toBeNull();

    user.githubLogin = 'second';
    await ds.manager.save(User, user);
    await users.applyGithubLogin(user, '');
    await ds.manager.save(User, user);
    expect((await users.findByUuid(user.uuid)).githubLogin).toBeNull();
  });

  it('rejects a login already claimed by another user (case-insensitive)', async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const claimer = await ds.manager.save(
      User,
      ds.manager.create(User, {
        email: `c-${u}@x.test`,
        firstName: 'C',
        lastName: 'C',
        githubLogin: 'octocat',
      }),
    );
    const other = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `d-${u}@x.test`, firstName: 'D', lastName: 'D' }),
    );
    await expect(users.applyGithubLogin(other, 'OctoCat')).rejects.toMatchObject({
      status: 409,
    });
    expect(claimer.githubLogin).toBe('octocat');
  });
});

describe('GitHub linking — WorkspacesService.setMemberGithubLogin', () => {
  let workspace: Workspace;
  let owner: User;
  let member: User;

  beforeEach(async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    owner = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `o-${u}@x.test`, firstName: 'O', lastName: 'O' }),
    );
    member = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `m-${u}@x.test`, firstName: 'M', lastName: 'M' }),
    );
    workspace = await ds.manager.save(
      Workspace,
      ds.manager.create(Workspace, { name: `W-${u}`, slug: `w-${u}`, ownerId: owner.id }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: workspace.id,
        userId: owner.id,
        role: WorkspaceRole.Owner,
      }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: workspace.id,
        userId: member.id,
        role: WorkspaceRole.Member,
      }),
    );
  });

  it('saves the login lowercased', async () => {
    const updated = await workspaces.setMemberGithubLogin(
      workspace.uuid,
      member.uuid,
      'GitHubFan',
    );
    expect(updated.githubLogin).toBe('githubfan');
  });

  it('clears when given null', async () => {
    await workspaces.setMemberGithubLogin(workspace.uuid, member.uuid, 'octofan');
    const cleared = await workspaces.setMemberGithubLogin(workspace.uuid, member.uuid, null);
    expect(cleared.githubLogin).toBeNull();
  });

  it('rejects when user is not a member of the workspace', async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const outsider = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `x-${u}@x.test`, firstName: 'X', lastName: 'X' }),
    );
    await expect(
      workspaces.setMemberGithubLogin(workspace.uuid, outsider.uuid, 'foo'),
    ).rejects.toMatchObject({ status: 404 });
  });
});
