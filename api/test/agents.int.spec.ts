import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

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
});
