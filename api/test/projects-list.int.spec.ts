import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

/**
 * Regression coverage for D-001 — `ProjectsService.spaceUuidsForProjects` was
 * emitting SQLite-style `?` placeholders against PostgreSQL, which 500'd for
 * any non-Owner/Admin caller. These tests pin that the listing path works
 * end-to-end across the empty / single / many / mixed-space / no-space cases.
 */
describe('ProjectsService.findAllForWorkspace — pg placeholder regression (D-001)', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let spaces: SpacesService;
  let projects: ProjectsService;
  let ownerUuid: string;
  let memberEmail: string;
  let workspaceUuid: string;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: false });
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    spaces = app.get(SpacesService);
    projects = app.get(ProjectsService);

    const owner = await users.create({
      email: 'd001-owner@test.local',
      firstName: 'Owen',
      lastName: 'Owner',
    });
    ownerUuid = owner.uuid;
    memberEmail = 'd001-member@test.local';
    await users.create({ email: memberEmail, firstName: 'Mae', lastName: 'Member' });

    const ws = await workspaces.create({
      name: 'D001 WS',
      ownerUuid,
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;
  });

  afterAll(async () => {
    await app.close();
  });

  it('Owner caller — empty workspace returns no items, no SQL error', async () => {
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: 'd001-owner@test.local', role: WorkspaceRole.Owner },
    );
    expect(res.items).toHaveLength(0);
    expect(res.meta.total).toBe(0);
  });

  it('Member caller — empty workspace returns no items (would have 500 before fix)', async () => {
    // The fix path is gated on caller.role !== Owner && !== Admin. Empty input
    // path bails before the SQL builds, so this baseline confirms the empty
    // case still works for non-admins.
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: memberEmail, role: WorkspaceRole.Member },
    );
    expect(res.items).toHaveLength(0);
  });

  it('Member caller — single project in a single space resolves without 500', async () => {
    const space = await spaces.create({
      workspaceUuid,
      name: 'Single Space',
    } as Parameters<SpacesService['create']>[0]);
    await projects.create({
      workspaceUuid,
      spaceUuid: space.uuid,
      name: 'D001 P1',
      key: 'D1',
      createdByUuid: ownerUuid,
    } as Parameters<ProjectsService['create']>[0]);

    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: memberEmail, role: WorkspaceRole.Member },
    );
    expect(res.items.length).toBeGreaterThanOrEqual(1);
    expect(res.items.find((p) => p.key === 'D1')).toBeDefined();
  });

  it('Member caller — many projects across many spaces does not 500 (the original bug case)', async () => {
    // Create 5 distinct spaces, one project each → spaceUuidsForProjects has to
    // build a 5-placeholder IN(...) clause. Pre-fix this 500'd with
    // `syntax error at or near ")"` on Postgres.
    const created: Array<{ key: string; spaceUuid: string }> = [];
    for (let i = 0; i < 5; i++) {
      const space = await spaces.create({
        workspaceUuid,
        name: `Many Space ${i}`,
      } as Parameters<SpacesService['create']>[0]);
      const key = `M${i}`;
      await projects.create({
        workspaceUuid,
        spaceUuid: space.uuid,
        name: `Many P${i}`,
        key,
        createdByUuid: ownerUuid,
      } as Parameters<ProjectsService['create']>[0]);
      created.push({ key, spaceUuid: space.uuid });
    }

    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: memberEmail, role: WorkspaceRole.Member },
    );
    for (const c of created) {
      expect(res.items.find((p) => p.key === c.key)).toBeDefined();
    }
  });

  it('Member caller without email — null email path still works', async () => {
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: null, role: WorkspaceRole.Member },
    );
    // Should not throw; allowlist filter accepts null email.
    expect(Array.isArray(res.items)).toBe(true);
  });

  it('Viewer caller — same code path as Member, no 500', async () => {
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: memberEmail, role: WorkspaceRole.Viewer },
    );
    expect(Array.isArray(res.items)).toBe(true);
  });

  it('Admin caller — short-circuits past spaceUuidsForProjects (sanity)', async () => {
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 0, take: 50, page: 1, pageSize: 50 },
      { email: 'd001-owner@test.local', role: WorkspaceRole.Admin },
    );
    expect(res.items.length).toBeGreaterThan(0);
  });

  it('No caller (dev mode / FEATURE_AUTH_ENABLED=false) — short-circuits, no 500', async () => {
    const res = await projects.findAllForWorkspace(workspaceUuid, {
      skip: 0,
      take: 50,
      page: 1,
      pageSize: 50,
    });
    expect(res.items.length).toBeGreaterThan(0);
  });

  it('Pagination respected for Member caller (skip past available items)', async () => {
    const res = await projects.findAllForWorkspace(
      workspaceUuid,
      { skip: 1000, take: 50, page: 21, pageSize: 50 },
      { email: memberEmail, role: WorkspaceRole.Member },
    );
    expect(res.items).toHaveLength(0);
  });
});
