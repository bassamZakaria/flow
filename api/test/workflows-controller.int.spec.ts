/**
 * Regression tests for workflow controllers.
 *
 * Covers fixes:
 *  - Workspace resolution from the authenticated caller's workspace membership.
 *  - Draft idempotency: POST /workflows/:uuid/versions returns the existing
 *    draft instead of creating a new empty one each time.
 *  - Auto-clone-from-published: when no draft exists, the new draft is
 *    populated from the workflow's currentVersion (phases/steps/edges)
 *    rather than being empty.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';

describe('Workflow controllers', () => {
  let app: INestApplication;
  let workspaceUuid: string;
  let workflowUuid: string;
  let publishedVersionUuid: string;
  let ownerToken: string;

  const auth = () => `Bearer ${ownerToken}`;

  beforeAll(async () => {
    app = await createTestApp();

    const users = app.get(UsersService);
    const workspaces = app.get(WorkspacesService);

    const owner = await users.create({
      email: 'owner@workflow-fix.test',
      firstName: 'Owner',
      lastName: 'One',
    });

    const ws = await workspaces.create({
      ownerUuid: owner.uuid,
      name: 'Workflow Fix Workspace',
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;

    ownerToken = (await mintTestToken(app, 'owner@workflow-fix.test')).token;

    // workspaces.create seeds the default workflow (Default (Web App)) with
    // a published v1 (4 phases / 17 steps / 19 edges). Find it.
    const list = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/workflows`)
      .set('Authorization', auth())
      .expect(200);
    const wf = list.body.data[0];
    workflowUuid = wf.uuid;
    publishedVersionUuid = wf.currentVersion.uuid;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('workspace resolution', () => {
    it('GET /workspaces/:workspaceUuid/workflows returns workflows for that workspace', async () => {
      const res = await request(app.getHttpServer())
        .get(`/workspaces/${workspaceUuid}/workflows`)
        .set('Authorization', auth())
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(res.body.data[0].name).toBe('Default (Web App)');
    });

    it('GET /workflow-versions/:uuid returns the full version tree', async () => {
      const res = await request(app.getHttpServer())
        .get(`/workflow-versions/${publishedVersionUuid}`)
        .set('Authorization', auth())
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data.phases.length).toBe(4);
      expect(res.body.data.steps.length).toBe(17);
      expect(res.body.data.connections.length).toBeGreaterThan(0);
    });
  });

  describe('createDraft idempotency + auto-clone-from-published', () => {
    it('first call clones the published version into a populated draft', async () => {
      const res = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);

      expect(res.body.success).toBe(true);
      const draft = res.body.data;
      expect(draft.status).toBe('DRAFT');
      expect(draft.versionNumber).toBe(2);

      const tree = await request(app.getHttpServer())
        .get(`/workflow-versions/${draft.uuid}`)
        .set('Authorization', auth())
        .expect(200);
      // Draft should be populated from the published version (not empty).
      expect(tree.body.data.phases.length).toBe(4);
      expect(tree.body.data.steps.length).toBe(17);
      expect(tree.body.data.connections.length).toBeGreaterThan(0);
    });

    it('repeated calls return the same draft instead of stacking new ones', async () => {
      const first = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);
      const second = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);
      const third = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);

      expect(second.body.data.uuid).toBe(first.body.data.uuid);
      expect(third.body.data.uuid).toBe(first.body.data.uuid);

      const versions = await request(app.getHttpServer())
        .get(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(200);
      // Exactly two versions: the published v1 and the single draft v2.
      expect(versions.body.data.length).toBe(2);
    });

    it('cloned draft has fresh phase/step UUIDs (no unique-constraint conflict with source)', async () => {
      // The previous clone code copied source UUIDs verbatim, which broke the
      // workflow_phase.uuid / workflow_step.uuid unique indexes whenever the
      // source row still existed. The fix lets the database generate fresh
      // UUIDs for the clone.
      const draftRes = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);
      const draft = draftRes.body.data;

      const [draftTree, publishedTree] = await Promise.all([
        request(app.getHttpServer())
          .get(`/workflow-versions/${draft.uuid}`)
          .set('Authorization', auth())
          .expect(200),
        request(app.getHttpServer())
          .get(`/workflow-versions/${publishedVersionUuid}`)
          .set('Authorization', auth())
          .expect(200),
      ]);

      const draftPhaseUuids = new Set(draftTree.body.data.phases.map((p: { uuid: string }) => p.uuid));
      const publishedPhaseUuids = new Set(publishedTree.body.data.phases.map((p: { uuid: string }) => p.uuid));
      // No overlap — UUIDs were regenerated.
      for (const uuid of draftPhaseUuids) {
        expect(publishedPhaseUuids.has(uuid)).toBe(false);
      }
    });
  });

  describe('enforceConnections + connections round-trip', () => {
    it('PATCH /workflows/:uuid sets enforceConnections', async () => {
      const res = await request(app.getHttpServer())
        .patch(`/workflows/${workflowUuid}`)
        .set('Authorization', auth())
        .send({ enforceConnections: true })
        .expect(200);

      expect(res.body.data.enforceConnections).toBe(true);
    });

    it('PATCH /workflow-versions/:uuid round-trips connections without dependencies field', async () => {
      const draftRes = await request(app.getHttpServer())
        .post(`/workflows/${workflowUuid}/versions`)
        .set('Authorization', auth())
        .expect(201);
      const draftUuid = draftRes.body.data.uuid;

      const treeRes = await request(app.getHttpServer())
        .get(`/workflow-versions/${draftUuid}`)
        .set('Authorization', auth())
        .expect(200);
      const tree = treeRes.body.data;

      const phases = tree.phases.map((p: { uuid: string; name: string; color: string; position: number }) => ({
        uuid: p.uuid, name: p.name, color: p.color, position: p.position,
      }));
      const stepA = tree.steps[0] as { uuid: string; phaseUuid: string; name: string; behaviorKind: string; position: number; config: Record<string, unknown> };
      const stepT = tree.steps[tree.steps.length - 1] as { uuid: string; phaseUuid: string; name: string; behaviorKind: string; position: number; config: Record<string, unknown> };
      const steps = tree.steps.map((s: typeof stepA) => ({
        uuid: s.uuid, phaseUuid: s.phaseUuid, name: s.name,
        behaviorKind: s.behaviorKind, position: s.position, config: s.config,
      }));

      const res = await request(app.getHttpServer())
        .patch(`/workflow-versions/${draftUuid}`)
        .set('Authorization', auth())
        .send({
          phases,
          steps,
          connections: [{ fromStepUuid: stepA.uuid, toStepUuid: stepT.uuid, label: 'finish' }],
        })
        .expect(200);

      expect(res.body.data.connections).toHaveLength(1);
      expect(res.body.data.connections[0].label).toBe('finish');
      expect((res.body.data as { dependencies?: unknown }).dependencies).toBeUndefined();
    });
  });
});
