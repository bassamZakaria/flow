import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from '../../../test/helpers/test-app';
import { WorkspaceMemberGuard } from './workspace-member.guard';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let ds: DataSource;
let guard: WorkspaceMemberGuard;

beforeAll(async () => {
  app = await createTestApp();
  ds = app.get(DataSource);
  guard = app.get(WorkspaceMemberGuard);
});

afterAll(async () => {
  await app.close();
});

describe('WorkspaceMemberGuard', () => {
  let workspaceA: Workspace;
  let workspaceB: Workspace;
  let memberA: User;
  let memberB: User;

  beforeEach(async () => {
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    memberA = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `a-${u}@x.test`, firstName: 'A', lastName: 'A' }),
    );
    memberB = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `b-${u}@x.test`, firstName: 'B', lastName: 'B' }),
    );
    workspaceA = await ds.manager.save(
      Workspace,
      ds.manager.create(Workspace, { name: `A-${u}`, slug: `a-${u}`, ownerId: memberA.id }),
    );
    workspaceB = await ds.manager.save(
      Workspace,
      ds.manager.create(Workspace, { name: `B-${u}`, slug: `b-${u}`, ownerId: memberB.id }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: workspaceA.id,
        userId: memberA.id,
        role: WorkspaceRole.Member,
      }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: workspaceB.id,
        userId: memberB.id,
        role: WorkspaceRole.Member,
      }),
    );
  });

  it('returns numeric ids when every UUID is a member of the workspace', async () => {
    const ids = await guard.assertAllMembers([memberA.uuid], workspaceA.id);
    expect(ids).toEqual([String(memberA.id)]);
  });

  it('throws forbidden when any UUID is not a member of the workspace', async () => {
    await expect(
      guard.assertAllMembers([memberA.uuid, memberB.uuid], workspaceA.id),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('returns an empty array for an empty input', async () => {
    const ids = await guard.assertAllMembers([], workspaceA.id);
    expect(ids).toEqual([]);
  });
});
