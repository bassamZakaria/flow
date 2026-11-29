import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TasksService } from '@/apps/tasks/tasks.service';
import { createTestApp } from './helpers/test-app';
import { SeederModule } from '@/database/seeder/seeder.module';
import { SeederService } from '@/database/seeder/seeder.service';
import { DEMO_PROJECTS, DEMO_TASKS, DEMO_USERS, DemoStage, STAGE_STEP } from '@/database/seeder/demo-data';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { LifecycleStepStatus, TaskOverallStatus, WorkspaceRole } from '@/common/enums/domain.enums';

describe('Demo seeder', () => {
  let app: INestApplication;
  let ds: DataSource;
  let seeder: SeederService;

  beforeAll(async () => {
    app = await createTestApp({ extraImports: [SeederModule] });
    ds = app.get(DataSource);
    seeder = app.get(SeederService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates the demo workspace and is a no-op on the second run', async () => {
    expect(await seeder.run()).toEqual({ created: true });

    const workspace = await ds.getRepository(Workspace).findOneByOrFail({ slug: 'acme' });
    expect(workspace.name).toBe('Acme');
    expect(await ds.getRepository(User).count()).toBe(DEMO_USERS.length);
    expect(await ds.getRepository(Project).count()).toBe(DEMO_PROJECTS.length);
    expect(await ds.getRepository(Task).count()).toBe(DEMO_TASKS.length);

    const alex = await ds.getRepository(User).findOneByOrFail({ email: 'alex@example.com' });
    expect(alex.isSystemAdmin).toBe(true);
    const membership = await ds
      .getRepository(WorkspaceMember)
      .findOneByOrFail({ workspaceId: workspace.id, userId: alex.id });
    expect(membership.role).toBe(WorkspaceRole.Owner);

    const advanced = await ds.getRepository(Task).find({ relations: { boardColumn: true } });
    expect(new Set(advanced.map((t) => t.boardColumn?.name)).size).toBe(4);
    expect(await ds.getRepository(TaskLifecycleStep).count()).toBeGreaterThan(DEMO_TASKS.length);
    const deployedIds = (await ds.getRepository(WorkflowStep).findBy({ name: STAGE_STEP[DemoStage.Done]! })).map((s) => s.id);
    const deployed = advanced.filter((t) => t.currentStepId && deployedIds.includes(t.currentStepId));
    expect(deployed).toHaveLength(DEMO_TASKS.filter((t) => t.stage === DemoStage.Done).length);

    expect(await seeder.run()).toEqual({ created: false });
    expect(await ds.getRepository(Task).count()).toBe(DEMO_TASKS.length);
    expect(await ds.getRepository(Workspace).count()).toBe(1);
  });

  it('in-flight demo tasks have a started stage and every task has an estimate', async () => {
    const tasks = await ds.getRepository(Task).find();
    expect(tasks.every((t) => (t.estimatedTotalMinutes ?? 0) > 0)).toBe(true);
    const inFlight = DEMO_TASKS.filter((t) => [DemoStage.Design, DemoStage.Development, DemoStage.Review].includes(t.stage));
    expect(await ds.getRepository(TaskLifecycleStep).countBy({ status: LifecycleStepStatus.Active })).toBe(inFlight.length);
    expect(await ds.getRepository(Task).countBy({ overallStatus: TaskOverallStatus.Active })).toBe(inFlight.length);
  });

  it('keeps user changes on rerun', async () => {
    const project = await ds.getRepository(Project).findOneByOrFail({ key: DEMO_PROJECTS[0].key });
    await app.get(TasksService).create({ projectUuid: project.uuid, title: 'Made by a user' });
    expect(await seeder.run()).toEqual({ created: false });
    expect(await ds.getRepository(Task).count()).toBe(DEMO_TASKS.length + 1);
  });

  it('treats soft-deleted users as existing data', async () => {
    await ds.query('TRUNCATE "workspace", "user" CASCADE');
    const users = ds.getRepository(User);
    await users.softRemove(await users.save(users.create({ email: 'kept@test.local', firstName: 'Kept', lastName: 'User' })));
    expect(await seeder.run()).toEqual({ created: false });
    expect(await users.count({ withDeleted: true })).toBe(1);
  });

  it('cleans up after a failed seed so the next run starts fresh', async () => {
    await ds.query('TRUNCATE "workspace", "user" CASCADE');
    const create = jest.spyOn(app.get(TasksService), 'create').mockRejectedValueOnce(new Error('boom'));
    await expect(seeder.run()).rejects.toThrow('boom');
    create.mockRestore();
    expect(await ds.getRepository(User).count()).toBe(0);
    expect(await ds.getRepository(Workspace).count()).toBe(0);
    expect(await seeder.run()).toEqual({ created: true });
  });
});
