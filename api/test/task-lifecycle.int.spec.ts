import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { PhasesService } from '@/apps/phases/phases.service';
import { DesignStatus, DevStatus, PhaseType, TaskType } from '@/common/enums/domain.enums';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { DataSource } from 'typeorm';

describe('Task Lifecycle (integration)', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let projects: ProjectsService;
  let tasks: TasksService;
  let phases: PhasesService;
  let ds: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    projects = app.get(ProjectsService);
    tasks = app.get(TasksService);
    phases = app.get(PhasesService);
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates a task with 2 phases + step rows auto-created', async () => {
    const user = await users.create({
      email: 'lifecycle@test.local',
      firstName: 'Test',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'LC Workspace', ownerUuid: user.uuid });
    const project = await projects.create({
      workspaceUuid: ws.uuid,
      name: 'LC',
      key: 'LC',
    });

    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Lifecycle subject',
      type: TaskType.Task,
    });

    // Verify both phases created
    const phaseRows = await ds.getRepository(TaskPhase).find({ where: { taskId: task.id } });
    expect(phaseRows).toHaveLength(2);
    const types = phaseRows.map((p) => p.phaseType).sort();
    expect(types).toEqual([PhaseType.Design, PhaseType.Development]);

    // Verify steps for both phases
    const stepRows = await ds
      .getRepository(PhaseStep)
      .createQueryBuilder('s')
      .leftJoin(TaskPhase, 'p', 'p.id = s.task_phase_id')
      .where('p.task_id = :id', { id: task.id })
      .getCount();
    expect(stepRows).toBeGreaterThan(0);
    // 8 design step_keys (non-idle) + 7 dev step_keys = 15
    expect(stepRows).toBe(15);
  });

  it('walks the design phase through approve path', async () => {
    const user = await users.create({
      email: 'approve@test.local',
      firstName: 'A',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'AP Workspace', ownerUuid: user.uuid });
    const project = await projects.create({ workspaceUuid: ws.uuid, name: 'AP', key: 'AP' });
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Approve path',
      type: TaskType.Task,
    });
    const allPhases = await ds.getRepository(TaskPhase).find({ where: { taskId: task.id } });
    const designPhase = allPhases.find((p) => p.phaseType === PhaseType.Design)!;

    // Walk Design forward
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.ResearchAndIdeation });
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.PendingDesign });
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.Design });
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.PendingDesignReview });
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.DesignReview });

    // A review round should be open now
    let rounds = await ds.getRepository(ReviewRound).find({ where: { taskPhaseId: designPhase.id } });
    expect(rounds).toHaveLength(1);
    expect(rounds[0].status).toBe('IN_REVIEW');

    // Approve → Completed
    await phases.transition(designPhase.uuid, { toStatus: DesignStatus.Completed });

    rounds = await ds.getRepository(ReviewRound).find({ where: { taskPhaseId: designPhase.id } });
    expect(rounds[0].status).toBe('APPROVED');
    expect(rounds[0].completedAt).toBeTruthy();

    const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: designPhase.id });
    expect(refreshed.status).toBe(DesignStatus.Completed);
    expect(refreshed.completedAt).toBeTruthy();
  });

  it('handles changes-requested → re-review → approve with multiple review rounds', async () => {
    const user = await users.create({
      email: 'changes@test.local',
      firstName: 'C',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'CH Workspace', ownerUuid: user.uuid });
    const project = await projects.create({ workspaceUuid: ws.uuid, name: 'CH', key: 'CH' });
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Changes path',
      type: TaskType.Task,
    });
    const allPhases = await ds.getRepository(TaskPhase).find({ where: { taskId: task.id } });
    const dev = allPhases.find((p) => p.phaseType === PhaseType.Development)!;

    // Walk dev forward to PR review
    await phases.transition(dev.uuid, { toStatus: DevStatus.PendingDevelopment });
    await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
    await phases.transition(dev.uuid, { toStatus: DevStatus.PendingPrReviewAndTest });
    await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });

    // Changes requested → goes back to PendingPrCommentFixes
    await phases.transition(dev.uuid, {
      toStatus: DevStatus.PendingPrCommentFixes,
      comment: 'Needs more tests',
    });
    const refreshed1 = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
    expect(refreshed1.status).toBe(DevStatus.PendingPrCommentFixes);

    const rounds1 = await ds.getRepository(ReviewRound).find({
      where: { taskPhaseId: dev.id },
      order: { roundNumber: 'ASC' },
    });
    expect(rounds1).toHaveLength(1);
    expect(rounds1[0].status).toBe('CHANGES_REQUESTED');
    expect(rounds1[0].feedback).toBe('Needs more tests');

    // Fix comments → re-enter review
    await phases.transition(dev.uuid, { toStatus: DevStatus.FixPrComments });
    await phases.transition(dev.uuid, { toStatus: DevStatus.PendingPrReviewAndTest });
    await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });

    const rounds2 = await ds.getRepository(ReviewRound).find({
      where: { taskPhaseId: dev.id },
      order: { roundNumber: 'ASC' },
    });
    expect(rounds2).toHaveLength(2);
    expect(rounds2[1].roundNumber).toBe(2);
    expect(rounds2[1].status).toBe('IN_REVIEW');

    // Approve second round
    await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

    const rounds3 = await ds.getRepository(ReviewRound).find({
      where: { taskPhaseId: dev.id },
      order: { roundNumber: 'ASC' },
    });
    expect(rounds3[0].status).toBe('CHANGES_REQUESTED');
    expect(rounds3[1].status).toBe('APPROVED');
  });

  it('rejects illegal transitions with unprocessable error', async () => {
    const user = await users.create({
      email: 'illegal@test.local',
      firstName: 'I',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'IL Workspace', ownerUuid: user.uuid });
    const project = await projects.create({ workspaceUuid: ws.uuid, name: 'IL', key: 'IL' });
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: 'Illegal',
      type: TaskType.Task,
    });
    const [designPhase] = await ds.getRepository(TaskPhase).find({ where: { taskId: task.id } });

    await expect(
      phases.transition(designPhase.uuid, { toStatus: DesignStatus.Completed }),
    ).rejects.toThrow(/Illegal transition/);
  });

  it('reserves unique sequential task numbers per project', async () => {
    const user = await users.create({
      email: 'seq@test.local',
      firstName: 'S',
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: 'SEQ Workspace', ownerUuid: user.uuid });
    const project = await projects.create({ workspaceUuid: ws.uuid, name: 'SEQ', key: 'SEQ' });

    const t1 = await tasks.create({ projectUuid: project.uuid, title: 'one', type: TaskType.Task });
    const t2 = await tasks.create({ projectUuid: project.uuid, title: 'two', type: TaskType.Task });
    const t3 = await tasks.create({ projectUuid: project.uuid, title: 'three', type: TaskType.Task });

    expect(t1.taskNumber).toBe(1);
    expect(t2.taskNumber).toBe(2);
    expect(t3.taskNumber).toBe(3);
  });
});
