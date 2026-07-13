import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { InvitationsService } from '@/apps/invitations/invitations.service';
import { HrService } from '@/apps/hr/hr.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { TaskComment } from '@/data-service/entities/task/task-comment.entity';
import { VacationType } from '@/data-service/entities/hr/vacation-request.entity';

let app: INestApplication;
let users: UsersService;
let workspaces: WorkspacesService;
let projects: ProjectsService;
let spaces: SpacesService;
let tasks: TasksService;
let invitations: InvitationsService;
let hr: HrService;
let ds: DataSource;

let n = 0;
const email = (p: string) => `${p}-${++n}@sec.test`;

async function seedWorkspace(prefix: string) {
  const owner = await users.create({ email: email(prefix), firstName: prefix, lastName: 'Owner' });
  const ws = await workspaces.create({ name: `${prefix} WS`, ownerUuid: owner.uuid });
  const sp = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
  const project = await projects.create({
    workspaceUuid: ws.uuid,
    spaceUuid: sp.items[0].uuid,
    name: `${prefix} P`,
    key: (prefix.toUpperCase() + n).slice(0, 8),
  });
  return { owner, ws, project };
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  workspaces = app.get(WorkspacesService);
  projects = app.get(ProjectsService);
  spaces = app.get(SpacesService);
  tasks = app.get(TasksService);
  invitations = app.get(InvitationsService);
  hr = app.get(HrService);
  ds = app.get(DataSource);
});

afterAll(async () => {
  await app?.close();
});

describe('A5 — @SystemAdmin allows the global flag or workspace Owner/Admin', () => {
  it('a workspace owner without the flag is allowed /users', async () => {
    const { owner } = await seedWorkspace('a5owner');
    const token = (await mintTestToken(app, owner.email)).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBeLessThan(400);
  });

  it('a user with is_system_admin=true is allowed /users', async () => {
    const token = (await mintTestToken(app, email('a5allow'), { systemAdmin: true })).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBeLessThan(400);
  });

  it('a workspace admin without the flag is allowed /users', async () => {
    const { ws } = await seedWorkspace('a5admin');
    const admin = await users.create({ email: email('a5admin'), firstName: 'a5admin', lastName: 'Admin' });
    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });
    const token = (await mintTestToken(app, admin.email)).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBeLessThan(400);
  });

  it('a workspace member without the flag is denied /users', async () => {
    const { ws } = await seedWorkspace('a5member');
    const member = await users.create({ email: email('a5member'), firstName: 'a5member', lastName: 'Member' });
    await workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Member });
    const token = (await mintTestToken(app, member.email)).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('a user with no workspace membership is denied /users', async () => {
    const user = await users.create({ email: email('a5none'), firstName: 'a5none', lastName: 'User' });
    const token = (await mintTestToken(app, user.email)).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it('a workspace admin whose only membership is in a soft-deleted workspace is denied /users', async () => {
    const { ws } = await seedWorkspace('a5deleted');
    const admin = await users.create({
      email: email('a5deleted'),
      firstName: 'a5deleted',
      lastName: 'Admin',
    });
    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });
    await workspaces.remove(ws.uuid);
    const token = (await mintTestToken(app, admin.email)).token;
    const res = await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
  });
});

describe('A6 / A7 — OWNER cannot be granted via member/invitation APIs', () => {
  it('updateMemberRole rejects promoting to OWNER', async () => {
    const { ws, owner } = await seedWorkspace('a6');
    const member = await users.create({ email: email('a6m'), firstName: 'M', lastName: 'X' });
    await workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Member });
    await expect(
      workspaces.updateMemberRole(ws.uuid, member.uuid, { role: WorkspaceRole.Owner }),
    ).rejects.toThrow(/OWNER/i);
    // and the sitting owner cannot be demoted
    await expect(
      workspaces.updateMemberRole(ws.uuid, owner.uuid, { role: WorkspaceRole.Viewer }),
    ).rejects.toThrow(/owner/i);
  });

  it('addMember rejects role OWNER', async () => {
    const { ws } = await seedWorkspace('a6add');
    const member = await users.create({ email: email('a6a'), firstName: 'M', lastName: 'Y' });
    await expect(
      workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Owner }),
    ).rejects.toThrow(/OWNER/i);
  });

  it('invitation create rejects role OWNER', async () => {
    const { ws, owner } = await seedWorkspace('a7');
    await expect(
      invitations.create(ws.uuid, (owner as { id: number }).id, ['x@sec.test'], WorkspaceRole.Owner),
    ).rejects.toThrow(/OWNER/i);
  });
});

describe('A8 — comment author is the authenticated caller, not the body', () => {
  it('ignores a forged authorUuid and records the JWT user', async () => {
    const { owner, project } = await seedWorkspace('a8');
    const victim = await users.create({ email: email('a8victim'), firstName: 'V', lastName: 'Z' });
    const task = await tasks.create({ projectUuid: project.uuid, title: 'A8 task' });
    const token = (await mintTestToken(app, owner.email)).token;

    const res = await request(app.getHttpServer())
      .post(`/tasks/${task.uuid}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'hi', authorUuid: victim.uuid });
    expect(res.status).toBeLessThan(400);

    const saved = await ds.getRepository(TaskComment).findOne({
      where: { uuid: res.body?.data?.uuid },
      relations: { author: true },
    });
    expect(saved?.author?.uuid).toBe(owner.uuid);
    expect(saved?.author?.uuid).not.toBe(victim.uuid);
  });
});

describe('C3 — bulk task routes enforce workspace membership', () => {
  it('rejects a bulk update on a task in a workspace the caller is not a member of', async () => {
    const a = await seedWorkspace('c3a');
    const b = await seedWorkspace('c3b');
    const foreignTask = await tasks.create({ projectUuid: b.project.uuid, title: 'B task' });
    // caller is only a member of workspace A
    const token = (await mintTestToken(app, a.owner.email)).token;

    const res = await request(app.getHttpServer())
      .post('/tasks/bulk')
      .set('Authorization', `Bearer ${token}`)
      .send({ uuids: [foreignTask.uuid], patch: { priority: 'HIGH' } });
    expect(res.status).toBe(403);
  });
});

describe('A10 — confused-deputy: cannot link/reparent across workspaces', () => {
  it('rejects the real bypass: victim task in the URL, attacker-owned task in the body', async () => {
    // Attacker owns workspace A (and a task in it). Victim task lives in B, where
    // the attacker is NOT a member. The old fix resolved only the body target
    // (attacker's own workspace) and let this through; the guard must now also
    // resolve the URL task and reject on the workspace conflict.
    const attacker = await seedWorkspace('a10a');
    const b = await seedWorkspace('a10b');
    const attackerTask = await tasks.create({ projectUuid: attacker.project.uuid, title: 'mine' });
    const victim = await tasks.create({ projectUuid: b.project.uuid, title: 'victim' });
    const token = (await mintTestToken(app, attacker.owner.email)).token;

    const res = await request(app.getHttpServer())
      .post(`/tasks/${victim.uuid}/relationships`)
      .set('Authorization', `Bearer ${token}`)
      .send({ targetTaskUuid: attackerTask.uuid, type: 'RELATED' });
    expect(res.status).toBe(403);
  });

  it('rejects reparenting a task under a parent in a different project (same workspace)', async () => {
    const owner = await users.create({ email: email('a10p'), firstName: 'P', lastName: 'O' });
    const ws = await workspaces.create({ name: 'a10p WS', ownerUuid: owner.uuid });
    const sp = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
    const p1 = await projects.create({ workspaceUuid: ws.uuid, spaceUuid: sp.items[0].uuid, name: 'P1', key: 'AP1' + n });
    const p2 = await projects.create({ workspaceUuid: ws.uuid, spaceUuid: sp.items[0].uuid, name: 'P2', key: 'AP2' + n });
    const child = await tasks.create({ projectUuid: p1.uuid, title: 'child' });
    const foreignParent = await tasks.create({ projectUuid: p2.uuid, title: 'parent-other-project' });
    const token = (await mintTestToken(app, owner.email)).token;

    const res = await request(app.getHttpServer())
      .post(`/tasks/${child.uuid}/move`)
      .set('Authorization', `Bearer ${token}`)
      .send({ parentTaskUuid: foreignParent.uuid });
    expect(res.status).toBe(403);
  });
});

describe('HR approve/reject — decider must share an active workspace with the requester', () => {
  it('a workspace admin can approve a request from a member of their own workspace', async () => {
    const { ws } = await seedWorkspace('hrscope1');
    const member = await users.create({ email: email('hrscope1m'), firstName: 'M', lastName: 'X' });
    await workspaces.addMember(ws.uuid, { userUuid: member.uuid, role: WorkspaceRole.Member });
    const admin = await users.create({ email: email('hrscope1a'), firstName: 'A', lastName: 'D' });
    await workspaces.addMember(ws.uuid, { userUuid: admin.uuid, role: WorkspaceRole.Admin });

    const rec = await hr.create({
      requesterUuid: member.uuid,
      type: VacationType.Vacation,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-01-02'),
    });

    const token = (await mintTestToken(app, admin.email)).token;
    const res = await request(app.getHttpServer())
      .post(`/hr/vacation-requests/${rec.uuid}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deciderUuid: admin.uuid });
    expect(res.status).toBeLessThan(400);
  });

  it('a workspace admin of an unrelated workspace is denied approving a stranger\'s request', async () => {
    const a = await seedWorkspace('hrscope2a');
    const b = await seedWorkspace('hrscope2b');
    const stranger = await users.create({ email: email('hrscope2s'), firstName: 'S', lastName: 'X' });
    await workspaces.addMember(b.ws.uuid, { userUuid: stranger.uuid, role: WorkspaceRole.Member });

    const rec = await hr.create({
      requesterUuid: stranger.uuid,
      type: VacationType.Vacation,
      startDate: new Date('2027-02-01'),
      endDate: new Date('2027-02-02'),
    });

    const token = (await mintTestToken(app, a.owner.email)).token;
    const res = await request(app.getHttpServer())
      .post(`/hr/vacation-requests/${rec.uuid}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deciderUuid: a.owner.uuid });
    expect(res.status).toBe(403);
  });

  it('a global system admin can approve any request', async () => {
    const stranger = await users.create({ email: email('hrscope3'), firstName: 'St', lastName: 'X' });
    const rec = await hr.create({
      requesterUuid: stranger.uuid,
      type: VacationType.Vacation,
      startDate: new Date('2027-03-01'),
      endDate: new Date('2027-03-02'),
    });
    const { token, user } = await mintTestToken(app, email('hrscope3admin'), { systemAdmin: true });
    const res = await request(app.getHttpServer())
      .post(`/hr/vacation-requests/${rec.uuid}/approve`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deciderUuid: user.uuid });
    expect(res.status).toBeLessThan(400);
  });
});
