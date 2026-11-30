import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { DataSource } from 'typeorm';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';

describe('Agents and API keys', () => {
  let app: INestApplication;
  let workspaceUuid: string;
  let projectUuid: string;
  let ownerToken: string;
  let memberToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    const owner = await mintTestToken(app, 'agents-owner@test.local');
    const member = await mintTestToken(app, 'agents-member@test.local');
    ownerToken = owner.token;
    memberToken = member.token;
    const ws = await app.get(WorkspacesService).create({ name: 'Agents WS', ownerUuid: owner.user.uuid });
    workspaceUuid = ws.uuid;
    await app.get(WorkspacesService).addMember(ws.uuid, { userUuid: member.user.uuid, role: WorkspaceRole.Member });
    const space = (await app.get(SpacesService).listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 })).items[0];
    projectUuid = (await app.get(ProjectsService).create({ workspaceUuid, spaceUuid: space.uuid, name: 'Agents P', key: 'AGT' })).uuid;
  });

  afterAll(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('lets an admin create an agent whose key can create tasks and comments', async () => {
    const created = await http().post(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Build Bot' });
    expect(created.status).toBe(201);
    const { agent, apiKey } = created.body.data;
    expect(apiKey).toMatch(/^flow_ak_/);
    const asAgent = (r: request.Test) => r.set('Authorization', `Bearer ${apiKey}`);

    const task = await asAgent(http().post('/tasks')).send({ projectUuid, title: 'Opened by an agent' });
    expect(task.status).toBe(201);
    const comment = await asAgent(http().post(`/tasks/${task.body.data.uuid}/comments`)).send({ content: '<p>Done, see PR</p>' });
    expect(comment.status).toBe(201);

    const listed = await http().get(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${ownerToken}`);
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0].keys[0].lastUsedAt).not.toBeNull();
    expect(JSON.stringify(listed.body.data)).not.toContain(apiKey);

    expect((await asAgent(http().get(`/workspaces/${workspaceUuid}/agents`))).status).toBe(403);

    const revoked = await http()
      .delete(`/workspaces/${workspaceUuid}/agents/${agent.uuid}/keys/${agent.keys[0].uuid}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(revoked.body.data.revoked).toBe(true);
    expect((await asAgent(http().get(`/tasks/${task.body.data.uuid}`))).status).toBe(401);
  });

  it('keeps agent management admin-only and rejects unknown keys', async () => {
    expect((await http().post(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${memberToken}`).send({ name: 'Nope' })).status).toBe(403);
    expect((await http().get(`/projects/${projectUuid}/tasks`).set('Authorization', 'Bearer flow_ak_not-a-real-key')).status).toBe(401);
  });

  it('confines a key to its own workspace and keeps it away from admin routes', async () => {
    const created = await http().post(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Scoped Bot' });
    const { agent, apiKey } = created.body.data;
    const asAgent = (r: request.Test) => r.set('Authorization', `Bearer ${apiKey}`);

    const me = await asAgent(http().get('/auth/me'));
    expect(me.body.data.workspace.uuid).toBe(workspaceUuid);

    expect((await asAgent(http().post('/workspaces')).send({ name: 'Agent-owned' })).status).toBe(403);
    expect((await asAgent(http().get('/users'))).status).toBe(403);

    const other = await mintTestToken(app, 'agents-other-owner@test.local');
    const otherWs = await app.get(WorkspacesService).create({ name: 'Other WS', ownerUuid: other.user.uuid });
    const add = await http().post(`/workspaces/${otherWs.uuid}/members`).set('Authorization', `Bearer ${other.token}`).send({ userUuid: agent.uuid, role: WorkspaceRole.Member });
    expect(add.status).toBe(403);
    expect((await asAgent(http().get(`/workspaces/${otherWs.uuid}/projects`))).status).toBe(403);

    const otherSpace = (await app.get(SpacesService).listForWorkspace(otherWs.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 })).items[0];
    const otherProject = await app.get(ProjectsService).create({ workspaceUuid: otherWs.uuid, spaceUuid: otherSpace.uuid, name: 'Other P', key: 'OTH' });
    const otherTask = await http().post('/tasks').set('Authorization', `Bearer ${other.token}`).send({ projectUuid: otherProject.uuid, title: 'Not for agents' });
    const taskUuid = otherTask.body.data.uuid as string;
    const encoded = `%${taskUuid.charCodeAt(0).toString(16)}${taskUuid.slice(1)}`;
    for (const path of [`/tasks/${taskUuid}`, `/TASKS/${taskUuid}`, `/tasks/${encoded}`, `/TASKS/${taskUuid}/comments`]) {
      const read = await asAgent(http().get(path));
      expect({ path, status: read.status }).toEqual({ path, status: 403 });
    }
  });

  it('refuses keys on routes outside the agent allowlist, even with a self-workspace anchor', async () => {
    const { apiKey } = (await http().post(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Anchor Bot' })).body.data;
    const asAgent = (r: request.Test) => r.set('Authorization', `Bearer ${apiKey}`);
    expect((await asAgent(http().get(`/hr/vacation-requests/out-today?workspaceUuid=${workspaceUuid}`))).status).toBe(403);
    expect((await asAgent(http().delete(`/tasks/bulk?workspaceUuid=${workspaceUuid}`)).send({ uuids: [] })).status).toBe(403);
    expect((await asAgent(http().get(`/workspaces/${workspaceUuid}/members`))).status).toBe(403);
  });

  it('refuses to invite an agent into another workspace', async () => {
    const { agent } = (await http().post(`/workspaces/${workspaceUuid}/agents`).set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Invite Bot' })).body.data;
    const other = await mintTestToken(app, 'agents-inviter@test.local');
    const otherWs = await app.get(WorkspacesService).create({ name: 'Inviter WS', ownerUuid: other.user.uuid });
    const res = await http().post(`/workspaces/${otherWs.uuid}/invitations`).set('Authorization', `Bearer ${other.token}`).send({ emails: [agent.email] });
    expect(res.body.data.results[0]).toMatchObject({ status: 'error', message: expect.stringContaining('Agents belong') });
    const members = await http().get(`/workspaces/${otherWs.uuid}/members`).set('Authorization', `Bearer ${other.token}`);
    expect(JSON.stringify(members.body.data)).not.toContain(agent.uuid);
  });

  it('rejects keys whose workspace was deleted', async () => {
    const owner = await mintTestToken(app, 'agents-gone@test.local');
    const ws = await app.get(WorkspacesService).create({ name: 'Gone WS', ownerUuid: owner.user.uuid });
    const { apiKey } = (await http().post(`/workspaces/${ws.uuid}/agents`).set('Authorization', `Bearer ${owner.token}`).send({ name: 'Gone Bot' })).body.data;
    expect((await http().get('/auth/me').set('Authorization', `Bearer ${apiKey}`)).status).toBe(200);
    await app.get(DataSource).getRepository(Workspace).softDelete({ uuid: ws.uuid });
    expect((await http().get('/auth/me').set('Authorization', `Bearer ${apiKey}`)).status).toBe(401);
  });
});
