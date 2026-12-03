/**
 * Routes whose URL names no workspace (time reports, running timer, PR lookup, squads for a
 * user) must take a workspaceUuid and only return that workspace's data.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { UsersService } from '@/apps/users/users.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

describe('Workspace-scoped routes without a workspace in the URL', () => {
  let app: INestApplication;
  let alice: { token: string; user: { uuid: string } };
  let bob: { token: string; user: { uuid: string } };
  let wsA: string;
  let wsB: string;
  let taskB: string;
  let projectB: string;
  const http = () => request(app.getHttpServer());
  const as = (r: request.Test, token: string) => r.set('Authorization', `Bearer ${token}`);

  const setupWorkspace = async (ownerUuid: string, name: string, key: string) => {
    const ws = await app.get(WorkspacesService).create({ ownerUuid, name } as Parameters<WorkspacesService['create']>[0]);
    const spaces = await app.get(SpacesService).listForWorkspace(ws.uuid, {
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<SpacesService['listForWorkspace']>[1]);
    const project = await app.get(ProjectsService).create({
      workspaceUuid: ws.uuid,
      spaceUuid: spaces.items[0].uuid,
      name,
      key,
    } as Parameters<ProjectsService['create']>[0]);
    return { ws: ws.uuid, project: project.uuid };
  };

  beforeAll(async () => {
    app = await createTestApp();
    alice = await mintTestToken(app, 'ua-alice@isolation.test');
    bob = await mintTestToken(app, 'ua-bob@isolation.test');
    const a = await setupWorkspace(alice.user.uuid, 'UA A', 'UAA');
    const b = await setupWorkspace(bob.user.uuid, 'UA B', 'UAB');
    wsA = a.ws;
    wsB = b.ws;
    projectB = b.project;
    const task = await as(http().post('/tasks'), bob.token).send({ projectUuid: b.project, title: 'Bob secret task' });
    expect(task.status).toBe(201);
    taskB = task.body.data.uuid;
    const entry = await as(http().post('/time-entries'), bob.token).send({
      taskUuid: taskB,
      userUuid: bob.user.uuid,
      startTime: '2026-11-23T09:00:00.000Z',
      endTime: '2026-11-23T10:00:00.000Z',
    });
    expect(entry.status).toBe(201);
    const pr = await as(http().post(`/tasks/${taskB}/pull-requests`), bob.token).send({
      url: 'https://github.com/example/repo/pull/7',
    });
    expect(pr.status).toBe(201);
    const squad = await as(http().post('/squads'), bob.token).send({ workspaceUuid: wsB, name: 'Bob squad' });
    expect(squad.status).toBe(201);
    const member = await as(http().post(`/squads/${squad.body.data.uuid}/members`), bob.token).send({ userUuid: bob.user.uuid });
    expect(member.status).toBe(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('time entries and reports need a workspace the caller belongs to', async () => {
    for (const path of [
      '/time-entries',
      '/time-entries/reports/summary',
      '/time-entries/reports/estimates-vs-actuals',
      '/time-entries/reports/timesheet-weekly',
    ]) {
      const query = { weekStart: '2026-11-23' };
      expect((await as(http().get(path).query(query), alice.token)).status).toBe(403);
      expect((await as(http().get(path).query({ ...query, workspaceUuid: wsB }), alice.token)).status).toBe(403);
    }
  });

  it("time entries and reports leave out other workspaces' time", async () => {
    const own = { workspaceUuid: wsA };
    const list = await as(http().get('/time-entries').query(own), alice.token);
    expect(list.status).toBe(200);
    expect(list.body.data.items).toEqual([]);
    const summary = await as(http().get('/time-entries/reports/summary').query(own), alice.token);
    expect(summary.body.data.totalMinutes).toBe(0);
    const weekly = await as(http().get('/time-entries/reports/timesheet-weekly').query({ ...own, weekStart: '2026-11-23' }), alice.token);
    expect(weekly.body.data.grandTotal).toBe(0);

    const bobWeekly = await as(
      http().get('/time-entries/reports/timesheet-weekly').query({ workspaceUuid: wsB, weekStart: '2026-11-23' }),
      bob.token,
    );
    expect(bobWeekly.body.data.grandTotal).toBe(60);
  });

  it("the running timer is the caller's own", async () => {
    const other = await as(http().get('/time-entries/running').query({ userUuid: bob.user.uuid }), alice.token);
    expect(other.status).toBe(403);
    const mine = await as(http().get('/time-entries/running').query({ userUuid: alice.user.uuid }), alice.token);
    expect(mine.status).toBe(200);
  });

  it('PR lookup only finds tasks in the given workspace', async () => {
    const pr = { repo: 'example/repo', number: 7 };
    expect((await as(http().get('/pull-requests/lookup').query(pr), alice.token)).status).toBe(403);
    expect((await as(http().get('/pull-requests/lookup').query({ ...pr, workspaceUuid: wsB }), alice.token)).status).toBe(403);
    const own = await as(http().get('/pull-requests/lookup').query({ ...pr, workspaceUuid: wsA }), alice.token);
    expect(own.status).toBe(200);
    expect(own.body.data).toEqual([]);
    const bobs = await as(http().get('/pull-requests/lookup').query({ ...pr, workspaceUuid: wsB }), bob.token);
    expect((bobs.body.data as Array<{ uuid: string }>).map((t) => t.uuid)).toEqual([taskB]);
  });

  it("squads for a user only lists the given workspace's squads", async () => {
    const path = `/squads/for-user/${bob.user.uuid}`;
    expect((await as(http().get(path), alice.token)).status).toBe(403);
    const own = await as(http().get(path).query({ workspaceUuid: wsA }), alice.token);
    expect(own.status).toBe(200);
    expect(own.body.data.items).toEqual([]);
    const bobs = await as(http().get(path).query({ workspaceUuid: wsB }), bob.token);
    expect(bobs.body.data.items).toHaveLength(1);
  });

  it('project saved views work for members and stay closed to outsiders', async () => {
    const view = await as(http().post(`/projects/${projectB}/views`), bob.token).send({ name: 'Board', viewType: 'board' });
    expect(view.status).toBe(201);
    const path = `/views/${view.body.data.uuid}`;
    expect((await as(http().get(path), bob.token)).status).toBe(200);
    expect((await as(http().patch(path), bob.token).send({ name: 'Renamed' })).status).toBe(200);
    expect((await as(http().get(path), alice.token)).status).toBe(403);
    expect((await as(http().delete(path), alice.token)).status).toBe(403);
    expect((await as(http().delete(path), bob.token)).status).toBe(204);
  });

  it('watchers must be workspace members, and only the author edits a comment', async () => {
    expect((await as(http().post(`/tasks/${taskB}/watchers`), bob.token).send({ userUuid: alice.user.uuid })).status).toBe(403);
    const carol = await mintTestToken(app, 'ua-carol@isolation.test');
    await app.get(WorkspacesService).addMember(wsB, { userUuid: carol.user.uuid, role: WorkspaceRole.Member });
    const comment = await as(http().post(`/tasks/${taskB}/comments`), bob.token).send({ content: 'original' });
    const path = `/comments/${comment.body.data.uuid}`;
    expect((await as(http().patch(path), carol.token).send({ content: 'forged' })).status).toBe(403);
    expect((await as(http().patch(path), bob.token).send({ content: 'edited' })).status).toBe(200);
  });

  it('a deactivated user is locked out even with an unexpired token', async () => {
    const dave = await mintTestToken(app, 'ua-dave@isolation.test');
    expect((await as(http().get('/notifications/unread-count'), dave.token)).status).toBe(200);
    await app.get(UsersService).update(dave.user.uuid, { isActive: false } as Parameters<UsersService['update']>[1]);
    expect((await as(http().get('/notifications/unread-count'), dave.token)).status).toBe(401);
  });

  it('a task stays readable after the far end of its links is deleted', async () => {
    const far = await as(http().post('/tasks'), bob.token).send({ projectUuid: projectB, title: 'Far end' });
    const near = await as(http().post('/tasks'), bob.token).send({ projectUuid: projectB, title: 'Near end' });
    const nearUuid = near.body.data.uuid as string;
    await as(http().post(`/tasks/${nearUuid}/dependencies`), bob.token).send({ successorUuid: far.body.data.uuid });
    await as(http().post(`/tasks/${nearUuid}/relationships`), bob.token).send({ targetTaskUuid: far.body.data.uuid });
    expect((await as(http().delete(`/tasks/${far.body.data.uuid}`), bob.token)).status).toBe(204);
    for (const path of [`/tasks/${nearUuid}`, `/tasks/${nearUuid}/dependencies`, `/tasks/${nearUuid}/relationships`]) {
      expect((await as(http().get(path), bob.token)).status).toBe(200);
    }
  });

  it('malformed or unknown ids are rejected before any lookup', async () => {
    const nul = await as(http().delete(`/tasks/${taskB}`), alice.token).send({ projectUuid: 'abc\u0000' });
    expect(nul.status).toBe(400);
    const unknown = await as(http().get('/tasks/00000000-0000-4000-8000-000000000000'), alice.token);
    expect(unknown.status).toBe(404);
    const arr = await as(http().post('/tasks'), alice.token).send({ projectUuid: [taskB], title: 'x' });
    expect(arr.status).toBe(400);
    expect((await as(http().get(`/tasks/${taskB}`), bob.token)).status).toBe(200);
  });
});
