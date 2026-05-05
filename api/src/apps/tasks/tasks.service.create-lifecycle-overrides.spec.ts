import { INestApplication } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { createTestApp } from '../../../test/helpers/test-app';
import { TasksService } from './tasks.service';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowVersion } from '@/data-service/entities/workflow/workflow-version.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import {
  seedDefaultWorkflow,
  seedAssignProjects,
} from '@/apps/workflows/default-workflow.seed';

let app: INestApplication;
let ds: DataSource;
let tasks: TasksService;

beforeAll(async () => {
  app = await createTestApp();
  ds = app.get(DataSource);
  tasks = app.get(TasksService);
});

afterAll(async () => {
  await app.close();
});

interface Fixture {
  workspace: Workspace;
  project: Project;
  owner: User;
  member: User;
  steps: WorkflowStep[];
}

async function makeFixture(em: EntityManager): Promise<Fixture> {
  const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
  const owner = await em.save(
    User,
    em.create(User, { email: `owner-${u}@x.test`, firstName: 'Own', lastName: 'Er' }),
  );
  const workspace = await em.save(
    Workspace,
    em.create(Workspace, { name: `WS-${u}`, slug: `ws-${u}`, ownerId: owner.id }),
  );
  await em.save(
    WorkspaceMember,
    em.create(WorkspaceMember, {
      workspaceId: workspace.id,
      userId: owner.id,
      role: WorkspaceRole.Owner,
    }),
  );
  const member = await em.save(
    User,
    em.create(User, { email: `m-${u}@x.test`, firstName: 'Mem', lastName: 'Ber' }),
  );
  await em.save(
    WorkspaceMember,
    em.create(WorkspaceMember, {
      workspaceId: workspace.id,
      userId: member.id,
      role: WorkspaceRole.Member,
    }),
  );
  const space = await em.save(
    Space,
    em.create(Space, { workspaceId: workspace.id, name: `S-${u}` }),
  );
  const project = await em.save(
    Project,
    em.create(Project, {
      workspaceId: workspace.id,
      spaceId: space.id,
      name: `P-${u}`,
      key: `P${u.slice(-4)}`.toUpperCase(),
    }),
  );
  await seedDefaultWorkflow(em, workspace.id, owner.id);
  await seedAssignProjects(em, workspace.id);

  const workflow = await em.findOneOrFail(Workflow, {
    where: { workspaceId: workspace.id, isSystem: true },
  });
  const version = await em.findOneOrFail(WorkflowVersion, {
    where: { workflowId: workflow.id },
  });
  const steps = await em.find(WorkflowStep, {
    where: { workflowVersionId: version.id },
    order: { position: 'ASC' },
  });
  return { workspace, project, owner, member, steps };
}

describe('TasksService.create — per-step lifecycle overrides', () => {
  it('applies per-step assigneeUuids and estimatedMinutes from lifecycleSteps[]', async () => {
    const { project, member, steps } = await makeFixture(ds.manager);
    const targetStep = steps[0];

    const created = await tasks.create({
      projectUuid: project.uuid,
      title: 'override one step',
      lifecycleSteps: [
        {
          stepUuid: targetStep.uuid,
          assigneeUuids: [member.uuid],
          estimatedMinutes: 90,
        },
      ],
    } as any);

    const row = await ds.manager.findOneOrFail(TaskLifecycleStep, {
      where: { taskId: created.id, workflowStepId: targetStep.id },
    });
    expect(row.estimatedMinutes).toBe(90);
    expect(row.assigneeIds).toEqual([String(member.id)]);
  });

  it('rejects badRequest when stepUuid does not belong to the new task workflow', async () => {
    const { project } = await makeFixture(ds.manager);

    await expect(
      tasks.create({
        projectUuid: project.uuid,
        title: 'bogus step',
        lifecycleSteps: [
          {
            stepUuid: '00000000-0000-4000-8000-000000000000',
            estimatedMinutes: 10,
          },
        ],
      } as any),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('rejects forbidden when assigneeUuid is not a workspace member', async () => {
    const fxA = await makeFixture(ds.manager);

    // Second workspace with its own member, none in fxA's workspace.
    const u = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
    const otherOwner = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `oo-${u}@x.test`, firstName: 'Ot', lastName: 'Er' }),
    );
    const otherWs = await ds.manager.save(
      Workspace,
      ds.manager.create(Workspace, { name: `OW-${u}`, slug: `ow-${u}`, ownerId: otherOwner.id }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: otherWs.id,
        userId: otherOwner.id,
        role: WorkspaceRole.Owner,
      }),
    );
    const otherMember = await ds.manager.save(
      User,
      ds.manager.create(User, { email: `om-${u}@x.test`, firstName: 'Ot', lastName: 'Mr' }),
    );
    await ds.manager.save(
      WorkspaceMember,
      ds.manager.create(WorkspaceMember, {
        workspaceId: otherWs.id,
        userId: otherMember.id,
        role: WorkspaceRole.Member,
      }),
    );

    const targetStep = fxA.steps[0];
    await expect(
      tasks.create({
        projectUuid: fxA.project.uuid,
        title: 'cross-ws assignee',
        lifecycleSteps: [
          {
            stepUuid: targetStep.uuid,
            assigneeUuids: [otherMember.uuid],
          },
        ],
      } as any),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('still fans out task-level values to steps not present in lifecycleSteps[]', async () => {
    const { project, member, steps } = await makeFixture(ds.manager);
    const stepA = steps[0];
    // Pick a different non-Terminal step.
    const stepB = steps.find(
      (s) => s.id !== stepA.id && s.behaviorKind !== WorkflowStepBehavior.Terminal,
    )!;

    const created = await tasks.create({
      projectUuid: project.uuid,
      title: 'fan-out + override',
      assigneeUuids: [member.uuid],
      estimatedMinutes: 60,
      lifecycleSteps: [
        { stepUuid: stepA.uuid, estimatedMinutes: 15 },
      ],
    } as any);

    const rowA = await ds.manager.findOneOrFail(TaskLifecycleStep, {
      where: { taskId: created.id, workflowStepId: stepA.id },
    });
    const rowB = await ds.manager.findOneOrFail(TaskLifecycleStep, {
      where: { taskId: created.id, workflowStepId: stepB.id },
    });
    expect(rowA.estimatedMinutes).toBe(15);
    expect(rowB.estimatedMinutes).toBe(60);
  });

  it('a stepUuid present in lifecycleSteps[] with no values still opts out of fan-out', async () => {
    const { project, member, steps } = await makeFixture(ds.manager);
    const stepS = steps[0];
    // Pick a different non-Terminal step to receive the fan-out.
    const stepFanout = steps.find(
      (s) => s.id !== stepS.id && s.behaviorKind !== WorkflowStepBehavior.Terminal,
    )!;

    const created = await tasks.create({
      projectUuid: project.uuid,
      title: 'opt-out-only',
      assigneeUuids: [member.uuid],
      estimatedMinutes: 60,
      lifecycleSteps: [{ stepUuid: stepS.uuid }],
    } as any);

    const rowS = await ds.manager.findOneOrFail(TaskLifecycleStep, {
      where: { taskId: created.id, workflowStepId: stepS.id },
    });
    const rowFanout = await ds.manager.findOneOrFail(TaskLifecycleStep, {
      where: { taskId: created.id, workflowStepId: stepFanout.id },
    });

    // stepS opted out of fan-out — should NOT have received the task-level values.
    expect(rowS.estimatedMinutes).toBeNull();
    expect(rowS.assigneeIds).toBeNull();

    // stepFanout was not in lifecycleSteps[] — it should have received the fan-out.
    expect(rowFanout.estimatedMinutes).toBe(60);
    expect(rowFanout.assigneeIds).toEqual([String(member.id)]);
  });
});
