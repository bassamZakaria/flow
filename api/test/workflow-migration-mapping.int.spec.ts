/**
 * Integration tests for user-supplied step mapping on workflow migration.
 *
 * Covers the gap in workflow-migration.service: when a task is parked on a
 * step that was removed in the target version, the user can supply a
 * mapping { removedStepUuid → survivingStepUuid } and the migration moves
 * those tasks to the chosen destination.
 */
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
import { WorkflowVersionsService } from '@/apps/workflows/workflow-versions.service';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';

describe('Workflow migration with step mapping (dev-mode)', () => {
  let app: INestApplication;
  let ds: DataSource;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let projects: ProjectsService;
  let spaces: SpacesService;
  let tasks: TasksService;
  let versions: WorkflowVersionsService;

  let workspaceId: number;
  let workspaceUuid: string;
  let spaceUuid: string;
  let workflowUuid: string;
  let ownerToken: string;

  let counter = 0;
  const ue = (p: string) => `${p}-${++counter}@migration-mapping.test`;
  const auth = () => `Bearer ${ownerToken}`;

  async function currentWorkflow() {
    const list = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/workflows`)
      .set('Authorization', auth())
      .expect(200);
    return list.body.data[0];
  }

  async function makeProject(prefix: string) {
    const project = await projects.create({
      workspaceUuid,
      spaceUuid,
      name: `${prefix} Project ${counter}`,
      key: (prefix.toUpperCase() + counter).slice(0, 16),
    });
    return project;
  }

  async function parkTaskOnStep(taskUuid: string, stepName: string, versionUuid: string) {
    const stepRepo = ds.getRepository(WorkflowStep);
    const lifecycleRepo = ds.getRepository(TaskLifecycleStep);
    const taskRepo = ds.getRepository(Task);
    const versionRow = await ds.getRepository(WorkflowVersion).findOneByOrFail({ uuid: versionUuid });
    const target = await stepRepo.findOneByOrFail({
      workflowVersionId: versionRow.id,
      name: stepName,
    });
    const taskRow = await taskRepo.findOneByOrFail({ uuid: taskUuid });
    await lifecycleRepo.update(
      { taskId: taskRow.id, status: LifecycleStepStatus.Active },
      { status: LifecycleStepStatus.Todo },
    );
    const targetRow = await lifecycleRepo.findOneByOrFail({
      taskId: taskRow.id,
      workflowStepId: target.id,
    });
    await lifecycleRepo.update(targetRow.id, {
      status: LifecycleStepStatus.Active,
      enteredAt: new Date(),
    });
    // Migration code locates the parked step via task.currentStepId, so keep it
    // in sync with the row we just made Active.
    await taskRepo.update(taskRow.id, {
      currentStepId: target.id,
      currentPhaseId: target.workflowPhaseId,
    });
    return target;
  }

  /** Publish a new version of the workflow with the named steps removed. Returns new version uuid. */
  async function publishVersionWithoutSteps(removeNames: string[]): Promise<string> {
    const draft = await versions.createDraft(workspaceId, workflowUuid);
    const tree = await versions.getTree(workspaceId, draft.uuid);

    const removedUuids = new Set<string>(
      tree.steps.filter((s) => removeNames.includes(s.name)).map((s) => s.uuid),
    );
    const phases = tree.phases.map((p) => ({
      uuid: p.uuid, name: p.name, color: p.color, position: p.position,
    }));
    const steps = tree.steps
      .filter((s) => !removedUuids.has(s.uuid))
      .map((s) => ({
        uuid: s.uuid,
        phaseUuid: s.phaseUuid,
        name: s.name,
        behaviorKind: s.behaviorKind,
        position: s.position,
        config: s.config,
      }));

    // Keep connections that don't touch a removed step.
    const surviving = tree.connections.filter(
      (c: { fromStepUuid: string; toStepUuid: string }) =>
        !removedUuids.has(c.fromStepUuid) && !removedUuids.has(c.toStepUuid),
    );

    // Bridge each removed step: for every (pred → removed) and (removed → succ),
    // synthesize (pred → succ). Repeat until no removed-step connections remain
    // (handles consecutive removals).
    const bridged = [...tree.connections] as Array<{ uuid: string; fromStepUuid: string; toStepUuid: string; label: string | null }>;
    let changed = true;
    while (changed) {
      changed = false;
      for (const removedUuid of removedUuids) {
        const incoming = bridged.filter((c) => c.toStepUuid === removedUuid && !removedUuids.has(c.fromStepUuid));
        const outgoing = bridged.filter((c) => c.fromStepUuid === removedUuid && !removedUuids.has(c.toStepUuid));
        for (const inc of incoming) {
          for (const out of outgoing) {
            const exists = bridged.some(
              (c) => c.fromStepUuid === inc.fromStepUuid && c.toStepUuid === out.toStepUuid,
            );
            if (!exists) {
              bridged.push({
                uuid: '',
                fromStepUuid: inc.fromStepUuid,
                toStepUuid: out.toStepUuid,
                label: null,
              });
              changed = true;
            }
          }
        }
        // Also synthesize chain hops through consecutive removed steps.
        const incomingChain = bridged.filter((c) => c.toStepUuid === removedUuid && removedUuids.has(c.fromStepUuid));
        const outgoingChain = bridged.filter((c) => c.fromStepUuid === removedUuid && removedUuids.has(c.toStepUuid));
        for (const inc of incomingChain) {
          for (const out of outgoingChain) {
            const exists = bridged.some(
              (c) => c.fromStepUuid === inc.fromStepUuid && c.toStepUuid === out.toStepUuid,
            );
            if (!exists) {
              bridged.push({
                uuid: '',
                fromStepUuid: inc.fromStepUuid,
                toStepUuid: out.toStepUuid,
                label: null,
              });
              changed = true;
            }
          }
        }
      }
    }

    const connectionsOut = bridged
      .filter((c) => !removedUuids.has(c.fromStepUuid) && !removedUuids.has(c.toStepUuid))
      .map((c) => ({
        // Only keep uuid if it was an existing connection kept verbatim.
        uuid: surviving.find((s: { fromStepUuid: string; toStepUuid: string; uuid: string }) => s.fromStepUuid === c.fromStepUuid && s.toStepUuid === c.toStepUuid)?.uuid,
        fromStepUuid: c.fromStepUuid,
        toStepUuid: c.toStepUuid,
        label: c.label,
      }));

    await versions.bulkUpsert(workspaceId, draft.uuid, {
      phases, steps, connections: connectionsOut,
    });
    await versions.publish(workspaceId, draft.uuid, null);
    return draft.uuid;
  }

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    projects = app.get(ProjectsService);
    spaces = app.get(SpacesService);
    tasks = app.get(TasksService);
    versions = app.get(WorkflowVersionsService);

    const ownerEmail = ue('owner');
    const owner = await users.create({
      email: ownerEmail, firstName: 'Owner', lastName: 'One',
    });
    const ws = await workspaces.create({
      name: 'Migration Mapping Workspace',
      ownerUuid: owner.uuid,
    } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;
    const wsRow = await ds.getRepository('workspace').findOneByOrFail({ uuid: ws.uuid } as never);
    workspaceId = (wsRow as { id: number }).id;

    const wsSpaces = await spaces.listForWorkspace(ws.uuid, { page: 1, pageSize: 10, skip: 0, take: 10 });
    spaceUuid = wsSpaces.items[0].uuid;

    const wf = await ds.getRepository(Workflow).findOneByOrFail({ workspaceId, isSystem: true });
    workflowUuid = wf.uuid;

    ownerToken = (await mintTestToken(app, ownerEmail)).token;
  });

  afterAll(async () => {
    await app.close();
  });

  it('preview returns aggregateRemovedWithUsage + per-task entries; mapping migrates a task on a removed step', async () => {
    const project = await makeProject('mig1');
    const wfBefore = await currentWorkflow();
    const sourceVersionUuid = wfBefore.currentVersion.uuid;

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Stuck on Pending PR Review',
    } as Parameters<TasksService['create']>[0]);

    const stuckStep = await parkTaskOnStep(task.uuid, 'Pending PR Review', sourceVersionUuid);

    await publishVersionWithoutSteps(['Pending PR Review']);

    const wfAfter = await currentWorkflow();
    const targetVersionUuid = wfAfter.currentVersion.uuid;
    expect(targetVersionUuid).not.toBe(sourceVersionUuid);

    const previewRes = await request(app.getHttpServer())
      .get(`/projects/${project.uuid}/migration-preview`)
      .set('Authorization', auth())
      .query({ targetVersionUuid })
      .expect(200);

    // New shape: { aggregateRemovedWithUsage, tasks }. The aggregate is the
    // FE picker's source of truth; per-task `preview.removedWithUsage` carries
    // only that specific task's stranded step.
    expect(previewRes.body.data.aggregateRemovedWithUsage).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          step: expect.objectContaining({ name: 'Pending PR Review' }),
          taskCount: 1,
        }),
      ]),
    );

    const taskPreview = previewRes.body.data.tasks.find(
      (t: { taskUuid: string }) => t.taskUuid === task.uuid,
    );
    expect(taskPreview).toBeDefined();
    expect(taskPreview.preview.currentMappable).toBe(false);
    expect(taskPreview.preview.removedWithUsage).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          step: expect.objectContaining({ name: 'Pending PR Review' }),
          taskCount: 1,
        }),
      ]),
    );
    expect(Array.isArray(taskPreview.preview.targetSteps)).toBe(true);
    expect(taskPreview.preview.targetSteps.length).toBe(16);
    const prReview = taskPreview.preview.targetSteps.find(
      (s: { name: string }) => s.name === 'PR Review',
    );
    expect(prReview).toBeDefined();

    await request(app.getHttpServer())
      .post(`/projects/${project.uuid}/migrate-tasks`)
      .set('Authorization', auth())
      .send({
        targetVersionUuid,
        taskUuids: [task.uuid],
        stepMapping: { [stuckStep.uuid]: prReview.uuid },
      })
      .expect(201);

    const lifecycleRepo = ds.getRepository(TaskLifecycleStep);
    const stepRepo = ds.getRepository(WorkflowStep);
    const finalTask = await ds.getRepository(Task).findOneByOrFail({ uuid: task.uuid });
    const active = await lifecycleRepo.findOneByOrFail({
      taskId: finalTask.id,
      status: LifecycleStepStatus.Active,
    });
    const activeStep = await stepRepo.findOneByOrFail({ id: active.workflowStepId });
    expect(activeStep.name).toBe('PR Review');
    expect(activeStep.workflowVersionId).not.toBe(stuckStep.workflowVersionId);
  });

  it('aggregateRemovedWithUsage spans every task in the project, not just tasks[0]', async () => {
    // Guards against the bug where the FE used to read removedWithUsage from
    // tasks[0].preview. The BE filters that array per-task, so when a project
    // has multiple in-flight tasks parked on different removed steps, the
    // picker would silently miss rows for any step that wasn't on tasks[0].
    // Step choices avoid collision with the prior `mig1` test (which removed
    // 'Pending PR Review' from the workflow's current version).
    const project = await makeProject('mig-agg');
    const wfBefore = await currentWorkflow();
    const sourceVersionUuid = wfBefore.currentVersion.uuid;

    const taskA = await tasks.create({
      projectUuid: project.uuid,
      title: 'Parked on Research',
    } as Parameters<TasksService['create']>[0]);
    const taskB = await tasks.create({
      projectUuid: project.uuid,
      title: 'Parked on Fix Review Comments',
    } as Parameters<TasksService['create']>[0]);

    await parkTaskOnStep(taskA.uuid, 'Research', sourceVersionUuid);
    await parkTaskOnStep(taskB.uuid, 'Fix Review Comments', sourceVersionUuid);

    await publishVersionWithoutSteps(['Research', 'Fix Review Comments']);

    const wfAfter = await currentWorkflow();
    const targetVersionUuid = wfAfter.currentVersion.uuid;

    const previewRes = await request(app.getHttpServer())
      .get(`/projects/${project.uuid}/migration-preview`)
      .set('Authorization', auth())
      .query({ targetVersionUuid })
      .expect(200);

    const aggregateNames: string[] = previewRes.body.data.aggregateRemovedWithUsage
      .map((u: { step: { name: string } }) => u.step.name);
    expect(aggregateNames).toEqual(
      expect.arrayContaining(['Research', 'Fix Review Comments']),
    );
    expect(aggregateNames).toHaveLength(2);
  });

  it('rejects migrate when current step was removed and no mapping is provided', async () => {
    const project = await makeProject('mig2');
    const wfBefore = await currentWorkflow();
    const sourceVersionUuid = wfBefore.currentVersion.uuid;

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'No mapping provided',
    } as Parameters<TasksService['create']>[0]);

    await parkTaskOnStep(task.uuid, 'Pending Demo', sourceVersionUuid);

    await publishVersionWithoutSteps(['Pending Demo']);

    const wfAfter = await currentWorkflow();
    const targetVersionUuid = wfAfter.currentVersion.uuid;
    expect(targetVersionUuid).not.toBe(sourceVersionUuid);

    const res = await request(app.getHttpServer())
      .post(`/projects/${project.uuid}/migrate-tasks`)
      .set('Authorization', auth())
      .send({
        targetVersionUuid,
        taskUuids: [task.uuid],
      })
      .expect(400);

    const message = String(res.body.error?.message ?? res.body.message ?? '');
    expect(message).toMatch(/mapping/i);
  });
});
