import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { PhasesService } from '@/apps/phases/phases.service';
import { TaskLifecycleService } from '@/apps/tasks/task-lifecycle.service';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import {
  DesignStatus,
  DevStatus,
  PhaseType,
  ReviewRoundStatus,
  TaskDoneStatus,
  TaskOverallStatus,
  TaskType,
} from '@/common/enums/domain.enums';

describe('Phase / Status Transition Flow (integration)', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let projects: ProjectsService;
  let tasks: TasksService;
  let phases: PhasesService;
  let lifecycle: TaskLifecycleService;
  let ds: DataSource;

  let counter = 0;

  beforeAll(async () => {
    app = await createTestApp();
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    projects = app.get(ProjectsService);
    tasks = app.get(TasksService);
    phases = app.get(PhasesService);
    lifecycle = app.get(TaskLifecycleService);
    ds = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  async function createTaskContext(prefix?: string) {
    const tag = prefix ?? `t${++counter}`;
    const user = await users.create({
      email: `${tag}@test.local`,
      firstName: tag,
      lastName: 'User',
    });
    const ws = await workspaces.create({ name: `${tag} WS`, ownerUuid: user.uuid });
    const project = await projects.create({
      workspaceUuid: ws.uuid,
      name: tag,
      key: tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'PF',
    });
    const task = await tasks.create({
      projectUuid: project.uuid,
      title: `${tag} task`,
      type: TaskType.Task,
    });
    const phaseRows = await ds.getRepository(TaskPhase).find({ where: { taskId: task.id } });
    const design = phaseRows.find((p) => p.phaseType === PhaseType.Design)!;
    const dev = phaseRows.find((p) => p.phaseType === PhaseType.Development)!;
    return { user, ws, project, task, design, dev };
  }

  // ---------------------------------------------------------------------------
  // Design Phase Flow
  // ---------------------------------------------------------------------------
  describe('Design Phase Flow', () => {
    it('1 — full happy path: IDLE → RESEARCH → PENDING_DESIGN → DESIGN → PENDING_REVIEW → REVIEW → COMPLETED', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.ResearchAndIdeation });
      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(refreshed.status).toBe(DesignStatus.Completed);
    });

    it('2 — skip research: IDLE → PENDING_DESIGN', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(refreshed.status).toBe(DesignStatus.PendingDesign);
    });

    it('3 — skip pending design review: DESIGN → DESIGN_REVIEW', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(refreshed.status).toBe(DesignStatus.DesignReview);
    });

    it('4 — changes requested cycle: REVIEW → PENDING_FIXES → FIX → PENDING_REVIEW → REVIEW → COMPLETED', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, {
        toStatus: DesignStatus.PendingDesignCommentFixes,
        comment: 'Fix colors',
      });
      await phases.transition(design.uuid, { toStatus: DesignStatus.FixDesignComments });
      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(refreshed.status).toBe(DesignStatus.Completed);

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: design.id },
        order: { roundNumber: 'ASC' },
      });
      expect(rounds).toHaveLength(2);
      expect(rounds[0].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[0].feedback).toBe('Fix colors');
      expect(rounds[1].status).toBe(ReviewRoundStatus.Approved);
    });

    it('5 — direct fix from review: DESIGN_REVIEW → FIX_DESIGN_COMMENTS', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.FixDesignComments });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(refreshed.status).toBe(DesignStatus.FixDesignComments);
    });

    it('6 — multiple review rounds tracking (3 rounds with changes-requested)', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });

      for (let i = 0; i < 3; i++) {
        await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
        await phases.transition(design.uuid, {
          toStatus: DesignStatus.PendingDesignCommentFixes,
          comment: `Round ${i + 1} feedback`,
        });
        await phases.transition(design.uuid, { toStatus: DesignStatus.FixDesignComments });
        await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesignReview });
      }

      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: design.id },
        order: { roundNumber: 'ASC' },
      });
      expect(rounds).toHaveLength(4);
      expect(rounds[0].roundNumber).toBe(1);
      expect(rounds[1].roundNumber).toBe(2);
      expect(rounds[2].roundNumber).toBe(3);
      expect(rounds[3].roundNumber).toBe(4);

      expect(rounds[0].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[1].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[2].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[3].status).toBe(ReviewRoundStatus.Approved);

      expect(rounds[0].feedback).toBe('Round 1 feedback');
      expect(rounds[1].feedback).toBe('Round 2 feedback');
      expect(rounds[2].feedback).toBe('Round 3 feedback');
    });
  });

  // ---------------------------------------------------------------------------
  // Dev Phase Flow
  // ---------------------------------------------------------------------------
  describe('Dev Phase Flow', () => {
    it('7 — full happy path: IDLE → PENDING_DEV → DEV → PENDING_PR_REVIEW → PR_REVIEW → COMPLETED', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.PendingDevelopment });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PendingPrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(refreshed.status).toBe(DevStatus.Completed);
    });

    it('8 — skip pending dev: IDLE → DEVELOPMENT', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(refreshed.status).toBe(DevStatus.Development);
    });

    it('9 — skip pending PR review: DEVELOPMENT → PR_REVIEW_AND_TEST', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(refreshed.status).toBe(DevStatus.PrReviewAndTest);
    });

    it('10 — changes requested cycle: PR_REVIEW → PENDING_FIXES → FIX → PR_REVIEW → COMPLETED', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, {
        toStatus: DevStatus.PendingPrCommentFixes,
        comment: 'Needs more tests',
      });
      await phases.transition(dev.uuid, { toStatus: DevStatus.FixPrComments });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      const refreshed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(refreshed.status).toBe(DevStatus.Completed);

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: dev.id },
        order: { roundNumber: 'ASC' },
      });
      expect(rounds).toHaveLength(2);
      expect(rounds[0].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[0].feedback).toBe('Needs more tests');
      expect(rounds[1].status).toBe(ReviewRoundStatus.Approved);
    });
  });

  // ---------------------------------------------------------------------------
  // Illegal Transitions
  // ---------------------------------------------------------------------------
  describe('Illegal Transitions', () => {
    it('11 — IDLE → COMPLETED is rejected', async () => {
      const { design } = await createTaskContext();

      await expect(
        phases.transition(design.uuid, { toStatus: DesignStatus.Completed }),
      ).rejects.toThrow(/Illegal transition/);
    });

    it('12 — IDLE → DESIGN_REVIEW is rejected', async () => {
      const { design } = await createTaskContext();

      await expect(
        phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview }),
      ).rejects.toThrow(/Illegal transition/);
    });

    it('13 — COMPLETED → anything is rejected', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      await expect(
        phases.transition(design.uuid, { toStatus: DesignStatus.Idle }),
      ).rejects.toThrow(/Illegal transition/);

      await expect(
        phases.transition(design.uuid, { toStatus: DesignStatus.Design }),
      ).rejects.toThrow(/Illegal transition/);

      await expect(
        phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview }),
      ).rejects.toThrow(/Illegal transition/);
    });

    it('14 — cross-phase status (design phase with dev status) is rejected', async () => {
      const { design } = await createTaskContext();

      await expect(
        phases.transition(design.uuid, { toStatus: DevStatus.Development }),
      ).rejects.toThrow(/Illegal transition/);

      await expect(
        phases.transition(design.uuid, { toStatus: DevStatus.PrReviewAndTest }),
      ).rejects.toThrow(/Illegal transition/);
    });
  });

  // ---------------------------------------------------------------------------
  // Task Overall Status Derivation
  // ---------------------------------------------------------------------------
  describe('Task Overall Status Derivation', () => {
    it('15 — both phases IDLE → task is TODO', async () => {
      const { task } = await createTaskContext();

      const refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.overallStatus).toBe(TaskOverallStatus.Todo);
    });

    it('16 — one phase active → task is ACTIVE', async () => {
      const { task, design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });

      const refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.overallStatus).toBe(TaskOverallStatus.Active);
    });

    it('17 — both phases COMPLETED → task is DONE with doneStatus = PENDING_DEPLOYMENT', async () => {
      const { task, design, dev } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      const refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.overallStatus).toBe(TaskOverallStatus.Done);
      expect(refreshed.doneStatus).toBe(TaskDoneStatus.PendingDeployment);
    });

    it('18 — cancelled task stays cancelled even after phase transitions', async () => {
      const { task, design } = await createTaskContext();

      await tasks.update(task.uuid, { overallStatus: TaskOverallStatus.Cancelled });

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });

      const refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.overallStatus).toBe(TaskOverallStatus.Cancelled);
    });
  });

  // ---------------------------------------------------------------------------
  // Review Rounds
  // ---------------------------------------------------------------------------
  describe('Review Rounds', () => {
    it('19 — entering review creates ReviewRound with status IN_REVIEW', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: design.id },
      });
      expect(rounds).toHaveLength(1);
      expect(rounds[0].status).toBe(ReviewRoundStatus.InReview);
      expect(rounds[0].roundNumber).toBe(1);
      expect(rounds[0].startedAt).toBeTruthy();
    });

    it('20 — leaving review to COMPLETED closes round as APPROVED', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: design.id },
      });
      expect(rounds).toHaveLength(1);
      expect(rounds[0].status).toBe(ReviewRoundStatus.Approved);
      expect(rounds[0].completedAt).toBeTruthy();
    });

    it('21 — leaving review to PENDING_FIXES closes round as CHANGES_REQUESTED with feedback', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, {
        toStatus: DesignStatus.PendingDesignCommentFixes,
        comment: 'Please revise the spacing',
      });

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: design.id },
      });
      expect(rounds).toHaveLength(1);
      expect(rounds[0].status).toBe(ReviewRoundStatus.ChangesRequested);
      expect(rounds[0].feedback).toBe('Please revise the spacing');
      expect(rounds[0].completedAt).toBeTruthy();
    });

    it('22 — round number increments across cycles (1, 2, 3)', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });

      for (let i = 0; i < 3; i++) {
        await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
        if (i < 2) {
          await phases.transition(dev.uuid, { toStatus: DevStatus.PendingPrCommentFixes });
          await phases.transition(dev.uuid, { toStatus: DevStatus.FixPrComments });
          await phases.transition(dev.uuid, { toStatus: DevStatus.PendingPrReviewAndTest });
        }
      }

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: dev.id },
        order: { roundNumber: 'ASC' },
      });
      expect(rounds).toHaveLength(3);
      expect(rounds.map((r) => r.roundNumber)).toEqual([1, 2, 3]);
    });

    it('23 — reviewer UUID is stored on the review round', async () => {
      const { user, dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, {
        toStatus: DevStatus.PrReviewAndTest,
        reviewerUuid: user.uuid,
      });

      const rounds = await ds.getRepository(ReviewRound).find({
        where: { taskPhaseId: dev.id },
        relations: { reviewer: true },
      });
      expect(rounds).toHaveLength(1);
      expect(rounds[0].reviewerId).toBeTruthy();
      expect(rounds[0].reviewer!.uuid).toBe(user.uuid);
    });
  });

  // ---------------------------------------------------------------------------
  // Idempotent Transitions
  // ---------------------------------------------------------------------------
  describe('Idempotent Transitions', () => {
    it('24 — same-status transition is allowed and is a no-op', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      const first = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      const second = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });

      expect(second.status).toBe(DesignStatus.PendingDesign);
      expect(second.startedAt?.getTime()).toBe(first.startedAt?.getTime());
    });
  });

  // ---------------------------------------------------------------------------
  // Timestamps
  // ---------------------------------------------------------------------------
  describe('Timestamps', () => {
    it('25 — phase startedAt set on first non-idle transition', async () => {
      const { design } = await createTaskContext();

      const before = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(before.startedAt).toBeNull();

      await phases.transition(design.uuid, { toStatus: DesignStatus.ResearchAndIdeation });

      const after = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(after.startedAt).toBeTruthy();
      expect(after.startedAt).toBeInstanceOf(Date);
    });

    it('26 — phase completedAt set when reaching COMPLETED', async () => {
      const { design } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });

      const midway = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(midway.completedAt).toBeNull();

      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      const done = await ds.getRepository(TaskPhase).findOneByOrFail({ id: design.id });
      expect(done.completedAt).toBeTruthy();
      expect(done.completedAt).toBeInstanceOf(Date);
    });

    it('27 — phase completedAt cleared if phase reverts from completed', async () => {
      const { dev } = await createTaskContext();

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      const completed = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(completed.completedAt).toBeTruthy();

      // COMPLETED has no outgoing transitions, so completedAt clearing is tested
      // by directly verifying the lifecycle service logic: if a non-terminal
      // status is set on a phase that previously had completedAt, it gets nulled.
      // We verify the null-handling path by checking the service clears it.
      // Since COMPLETED → anything is illegal via transition, we verify the
      // logic by using the manager directly.
      await ds.transaction(async (manager) => {
        const phase = await manager.findOneByOrFail(TaskPhase, { id: dev.id });
        phase.status = DevStatus.PrReviewAndTest as any;
        await manager.save(TaskPhase, phase);

        await lifecycle.transitionPhase(manager, phase, DevStatus.PendingPrCommentFixes);
      });

      const reverted = await ds.getRepository(TaskPhase).findOneByOrFail({ id: dev.id });
      expect(reverted.completedAt).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  // Epic Tasks
  // ---------------------------------------------------------------------------
  describe('Epic Tasks', () => {
    it('28 — epic tasks do not get phases (0 phases created)', async () => {
      const tag = `epic${++counter}`;
      const user = await users.create({
        email: `${tag}@test.local`,
        firstName: tag,
        lastName: 'User',
      });
      const ws = await workspaces.create({ name: `${tag} WS`, ownerUuid: user.uuid });
      const project = await projects.create({
        workspaceUuid: ws.uuid,
        name: tag,
        key: tag.toUpperCase().slice(0, 8),
      });
      const epic = await tasks.create({
        projectUuid: project.uuid,
        title: `${tag} epic`,
        type: TaskType.Epic,
      });

      const phaseRows = await ds.getRepository(TaskPhase).find({ where: { taskId: epic.id } });
      expect(phaseRows).toHaveLength(0);
    });
  });

  // ---------------------------------------------------------------------------
  // Done Status Advancement
  // ---------------------------------------------------------------------------
  describe('Done Status Advancement', () => {
    it('29 — PENDING_DEPLOYMENT → PENDING_DEMO → PENDING_DOCUMENTATION → COMPLETED', async () => {
      const { task, design, dev } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      let refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.doneStatus).toBe(TaskDoneStatus.PendingDeployment);

      await ds.transaction(async (manager) => {
        refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
        await lifecycle.advanceDoneStatus(manager, refreshed, TaskDoneStatus.PendingDemo);
      });
      refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.doneStatus).toBe(TaskDoneStatus.PendingDemo);

      await ds.transaction(async (manager) => {
        refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
        await lifecycle.advanceDoneStatus(manager, refreshed, TaskDoneStatus.PendingDocumentation);
      });
      refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.doneStatus).toBe(TaskDoneStatus.PendingDocumentation);

      await ds.transaction(async (manager) => {
        refreshed = await manager.findOneOrFail(Task, { where: { id: task.id } });
        await lifecycle.advanceDoneStatus(manager, refreshed, TaskDoneStatus.Completed);
      });
      refreshed = await ds.getRepository(Task).findOneByOrFail({ id: task.id });
      expect(refreshed.doneStatus).toBe(TaskDoneStatus.Completed);
    });

    it('30 — cannot move done_status backward', async () => {
      const { task, design, dev } = await createTaskContext();

      await phases.transition(design.uuid, { toStatus: DesignStatus.PendingDesign });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Design });
      await phases.transition(design.uuid, { toStatus: DesignStatus.DesignReview });
      await phases.transition(design.uuid, { toStatus: DesignStatus.Completed });

      await phases.transition(dev.uuid, { toStatus: DevStatus.Development });
      await phases.transition(dev.uuid, { toStatus: DevStatus.PrReviewAndTest });
      await phases.transition(dev.uuid, { toStatus: DevStatus.Completed });

      await ds.transaction(async (manager) => {
        const t = await manager.findOneOrFail(Task, { where: { id: task.id } });
        await lifecycle.advanceDoneStatus(manager, t, TaskDoneStatus.PendingDemo);
      });

      await expect(
        ds.transaction(async (manager) => {
          const t = await manager.findOneOrFail(Task, { where: { id: task.id } });
          await lifecycle.advanceDoneStatus(manager, t, TaskDoneStatus.PendingDeployment);
        }),
      ).rejects.toThrow(/Cannot move done_status backward/);
    });
  });
});
