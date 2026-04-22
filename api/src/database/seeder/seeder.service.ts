import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Space } from '@/data-service/entities/space.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Label } from '@/data-service/entities/label/label.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLabel } from '@/data-service/entities/task/task-label.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import {
  LifecycleStepKey,
  LifecycleStepStatus,
  LIFECYCLE_STEP_ORDER,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  WorkspaceRole,
} from '@/common/enums/domain.enums';
import { TaskLifecycleService } from '@/apps/tasks/task-lifecycle.service';

const SEED_SOURCE = 'seed';

@Injectable()
export class SeederService {
  private readonly logger = new Logger(SeederService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly lifecycle: TaskLifecycleService,
  ) {}

  async run(): Promise<{ created: boolean }> {
    return this.dataSource.transaction(async (manager) => {
      const existingWs = await manager.findOne(Workspace, {
        where: { externalSource: SEED_SOURCE, externalId: 'seed-ws-1' },
      });
      if (existingWs) {
        this.logger.log('Seed already applied — skipping');
        return { created: false };
      }

      this.logger.log('Applying dev seed…');

      const users = await this.seedUsers(manager);
      const workspace = await this.seedWorkspace(manager, users);
      const space = await this.seedDefaultSpace(manager, workspace);
      await this.seedMembers(manager, workspace, users);
      const project = await this.seedProject(manager, workspace, space, users.sara.id);
      const board = await this.seedBoard(manager, project.id);
      const columns = await this.seedColumns(manager, board.id);
      const labels = await this.seedLabels(manager, workspace.id);
      const tasks = await this.seedTasks(manager, project, columns, labels, users);
      await this.seedTimeEntries(manager, tasks, users);
      await this.seedLargeProject(manager, workspace, space, users, labels);
      await this.seedStandupFixtures(manager, users);

      this.logger.log('Seed complete');
      return { created: true };
    });
  }

  private async seedUsers(manager: EntityManager) {
    const sara = await this.upsertUser(manager, { id: 'seed-user-sara', email: 'sara@flowpilot.local', firstName: 'Sara', lastName: 'Designer' });
    const ahmed = await this.upsertUser(manager, { id: 'seed-user-ahmed', email: 'ahmed@flowpilot.local', firstName: 'Ahmed', lastName: 'Reviewer' });
    const khaled = await this.upsertUser(manager, { id: 'seed-user-khaled', email: 'khaled@flowpilot.local', firstName: 'Khaled', lastName: 'Developer' });
    return { sara, ahmed, khaled };
  }

  private async upsertUser(manager: EntityManager, data: { id: string; email: string; firstName: string; lastName: string }): Promise<User> {
    const existing = await manager.findOne(User, { where: { externalSource: SEED_SOURCE, externalId: data.id } });
    if (existing) return existing;
    return manager.save(User, manager.create(User, {
      email: data.email, firstName: data.firstName, lastName: data.lastName,
      isActive: true, externalSource: SEED_SOURCE, externalId: data.id,
    }));
  }

  private async seedWorkspace(manager: EntityManager, users: { sara: User }): Promise<Workspace> {
    return manager.save(Workspace, manager.create(Workspace, {
      name: 'FlowPilot Team', description: 'Default workspace', slug: 'flowpilot-team',
      color: '#6366F1', ownerId: users.sara.id, externalSource: SEED_SOURCE, externalId: 'seed-ws-1',
    }));
  }

  private async seedDefaultSpace(manager: EntityManager, workspace: Workspace): Promise<Space> {
    return manager.save(
      Space,
      manager.create(Space, {
        workspaceId: workspace.id,
        name: 'General',
        color: '#6366F1',
        position: 0,
      }),
    );
  }

  private async seedMembers(manager: EntityManager, workspace: Workspace, users: { sara: User; ahmed: User; khaled: User }) {
    await manager.save(WorkspaceMember, [
      manager.create(WorkspaceMember, { workspaceId: workspace.id, userId: users.sara.id, role: WorkspaceRole.Owner }),
      manager.create(WorkspaceMember, { workspaceId: workspace.id, userId: users.ahmed.id, role: WorkspaceRole.Member }),
      manager.create(WorkspaceMember, { workspaceId: workspace.id, userId: users.khaled.id, role: WorkspaceRole.Member }),
    ]);
  }

  private async seedProject(manager: EntityManager, workspace: Workspace, space: Space, creatorId: number): Promise<Project> {
    return manager.save(Project, manager.create(Project, {
      workspaceId: workspace.id, spaceId: space.id, name: 'Demo Project', description: 'Tasks in various lifecycle states',
      key: 'DEMO', color: '#3B82F6', createdById: creatorId, taskSequence: 0,
      externalSource: SEED_SOURCE, externalId: 'seed-proj-1',
    }));
  }

  private async seedBoard(manager: EntityManager, projectId: number): Promise<Board> {
    const board = await manager.save(Board, manager.create(Board, { projectId, name: 'Kanban', isDefault: true }));
    await manager.update(Project, { id: projectId }, { defaultBoardId: board.id });
    return board;
  }

  private async seedColumns(manager: EntityManager, boardId: number): Promise<BoardColumn[]> {
    return manager.save(BoardColumn, [
      { name: 'Backlog', color: '#94A3B8', position: 0 },
      { name: 'In Progress', color: '#3B82F6', position: 1 },
      { name: 'Review', color: '#F59E0B', position: 2 },
      { name: 'Done', color: '#10B981', position: 3 },
    ].map((c) => manager.create(BoardColumn, { boardId, ...c })));
  }

  private async seedLabels(manager: EntityManager, workspaceId: number): Promise<Label[]> {
    return manager.save(Label, [
      { name: 'frontend', color: '#3B82F6' },
      { name: 'backend', color: '#10B981' },
    ].map((l) => manager.create(Label, {
      workspaceId, name: l.name, color: l.color,
      externalSource: SEED_SOURCE, externalId: `seed-label-${l.name}`,
    })));
  }

  private async seedTasks(
    manager: EntityManager,
    project: Project,
    columns: BoardColumn[],
    labels: Label[],
    users: { sara: User; ahmed: User; khaled: User },
  ): Promise<Task[]> {
    const [backlog, inProgress, review, done] = columns;

    const specs: Array<{
      external: string;
      title: string;
      type: TaskType;
      priority: TaskPriority;
      column: BoardColumn;
      lifecycleStatus: LifecycleStepKey | null;
      overallStatus: TaskOverallStatus;
    }> = [
      { external: 'seed-task-1', title: 'Set up project repo + CI', type: TaskType.Task, priority: TaskPriority.Medium, column: backlog, lifecycleStatus: null, overallStatus: TaskOverallStatus.Todo },
      { external: 'seed-task-2', title: 'Design login screen', type: TaskType.Task, priority: TaskPriority.High, column: inProgress, lifecycleStatus: LifecycleStepKey.Design, overallStatus: TaskOverallStatus.Active },
      { external: 'seed-task-3', title: 'Fix double-submit on checkout', type: TaskType.Bug, priority: TaskPriority.Urgent, column: review, lifecycleStatus: LifecycleStepKey.DesignReview, overallStatus: TaskOverallStatus.Active },
      { external: 'seed-task-4', title: 'Build notification service', type: TaskType.Task, priority: TaskPriority.Medium, column: inProgress, lifecycleStatus: LifecycleStepKey.Development, overallStatus: TaskOverallStatus.Active },
      { external: 'seed-task-5', title: 'Add search to task list', type: TaskType.Task, priority: TaskPriority.High, column: review, lifecycleStatus: LifecycleStepKey.PrReview, overallStatus: TaskOverallStatus.Active },
      { external: 'seed-task-6', title: 'Upgrade Node to 22 LTS', type: TaskType.Task, priority: TaskPriority.Low, column: done, lifecycleStatus: LifecycleStepKey.Done, overallStatus: TaskOverallStatus.Done },
      { external: 'seed-task-7', title: 'Deploy v0.1 to staging', type: TaskType.Task, priority: TaskPriority.Medium, column: done, lifecycleStatus: LifecycleStepKey.Done, overallStatus: TaskOverallStatus.Done },
      { external: 'seed-task-8', title: 'Billing module (epic)', type: TaskType.Epic, priority: TaskPriority.High, column: backlog, lifecycleStatus: null, overallStatus: TaskOverallStatus.Todo },
    ];

    const created: Task[] = [];
    for (const spec of specs) {
      await manager.query('UPDATE project SET task_sequence = task_sequence + 1 WHERE id = ?', [project.id]);
      const row = (await manager.query('SELECT task_sequence AS n FROM project WHERE id = ?', [project.id])) as Array<{ n: number }>;
      const taskNumber = row[0]?.n ?? 1;

      const task = await manager.save(Task, manager.create(Task, {
        projectId: project.id, boardColumnId: spec.column.id, taskNumber,
        title: spec.title, type: spec.type, priority: spec.priority,
        creatorId: users.sara.id, position: created.length * 1000 + 1000,
        overallStatus: spec.overallStatus, lifecycleStatus: spec.lifecycleStatus,
        externalSource: SEED_SOURCE, externalId: spec.external,
      }));

      if (created.length % 2 === 0) {
        await manager.save(TaskLabel, manager.create(TaskLabel, { taskId: task.id, labelId: labels[0].id }));
      } else {
        await manager.save(TaskLabel, manager.create(TaskLabel, { taskId: task.id, labelId: labels[1].id }));
      }

      if (spec.type !== TaskType.Epic) {
        await this.lifecycle.initializeLifecycle(manager, task);

        // Set lifecycle steps to match the target status
        if (spec.lifecycleStatus) {
          const steps = await manager.find(TaskLifecycleStep, { where: { taskId: task.id }, order: { position: 'ASC' } });
          const targetIdx = LIFECYCLE_STEP_ORDER.indexOf(spec.lifecycleStatus);
          const now = new Date();
          for (const step of steps) {
            const stepIdx = LIFECYCLE_STEP_ORDER.indexOf(step.stepKey);
            if (stepIdx < targetIdx) {
              step.status = LifecycleStepStatus.Done;
              step.enteredAt = new Date(now.getTime() - (targetIdx - stepIdx) * 24 * 60 * 60 * 1000);
              step.completedAt = new Date(now.getTime() - (targetIdx - stepIdx - 1) * 24 * 60 * 60 * 1000);
              step.timeSpentMinutes = 60 + stepIdx * 30;
            } else if (stepIdx === targetIdx) {
              step.status = LifecycleStepStatus.Active;
              step.enteredAt = new Date(now.getTime() - 2 * 60 * 60 * 1000);
            }
            await manager.save(TaskLifecycleStep, step);
          }
        }
      }

      created.push(task);
    }

    return created;
  }

  private async seedTimeEntries(manager: EntityManager, tasks: Task[], users: { khaled: User }) {
    const demo4 = tasks[3];
    const demo5 = tasks[4];
    const now = Date.now();

    await manager.save(TimeEntry, manager.create(TimeEntry, {
      taskId: demo4.id, userId: users.khaled.id,
      lifecycleStepKey: LifecycleStepKey.Development,
      description: 'Initial implementation',
      startTime: new Date(now - 2 * 24 * 60 * 60 * 1000),
      endTime: new Date(now - 2 * 24 * 60 * 60 * 1000 + 90 * 60 * 1000),
      durationMinutes: 90, isManual: false,
      externalSource: SEED_SOURCE, externalId: 'seed-time-1',
    }));

    await manager.save(TimeEntry, manager.create(TimeEntry, {
      taskId: demo5.id, userId: users.khaled.id,
      lifecycleStepKey: LifecycleStepKey.PrReview,
      description: 'Addressing PR feedback',
      startTime: new Date(now - 30 * 60 * 1000),
      endTime: null, durationMinutes: null, isManual: false,
      externalSource: SEED_SOURCE, externalId: 'seed-time-2',
    }));
  }

  private async seedLargeProject(
    manager: EntityManager,
    workspace: Workspace,
    space: Space,
    users: { sara: User; ahmed: User; khaled: User },
    labels: Label[],
  ) {
    const existing = await manager.findOne(Project, { where: { externalSource: SEED_SOURCE, externalId: 'seed-proj-large' } });
    if (existing) return;

    this.logger.log('Seeding large project (60 tasks)…');

    const project = await manager.save(Project, manager.create(Project, {
      workspaceId: workspace.id, spaceId: space.id, name: 'Platform Rebuild', description: 'Large project for testing',
      key: 'PLAT', color: '#8B5CF6', createdById: users.sara.id, taskSequence: 0,
      externalSource: SEED_SOURCE, externalId: 'seed-proj-large',
    }));

    const board = await manager.save(Board, manager.create(Board, { projectId: project.id, name: 'Kanban', isDefault: true }));
    await manager.update(Project, { id: project.id }, { defaultBoardId: board.id });

    const cols = await manager.save(BoardColumn, [
      { name: 'Backlog', color: '#94A3B8', position: 0 },
      { name: 'In Progress', color: '#3B82F6', position: 1 },
      { name: 'Review', color: '#F59E0B', position: 2 },
      { name: 'Done', color: '#10B981', position: 3 },
    ].map((c) => manager.create(BoardColumn, { boardId: board.id, ...c })));

    const allUsers = [users.sara, users.ahmed, users.khaled];
    const priorities = [TaskPriority.Urgent, TaskPriority.High, TaskPriority.Medium, TaskPriority.Low, TaskPriority.None];
    const types = [TaskType.Task, TaskType.Task, TaskType.Task, TaskType.Bug, TaskType.Task];
    const lifecycleStatuses = [null, LifecycleStepKey.Design, LifecycleStepKey.Development, LifecycleStepKey.PrReview, LifecycleStepKey.Done];

    const TASK_COUNT = 60;
    const taskTitles = [
      'Refactor auth middleware', 'Add rate limiting', 'Implement caching layer',
      'Update API docs', 'Fix memory leak in worker', 'Add health check endpoint',
      'Migrate to new DB schema', 'Add unit tests for service', 'Build admin panel',
      'Optimize database queries', 'Add logging middleware', 'Create user onboarding flow',
      'Implement file upload', 'Add export to PDF', 'Build notification preferences',
      'Fix timezone handling', 'Add search indexing', 'Implement batch processing',
      'Create dashboard widgets', 'Add analytics tracking', 'Build settings page',
      'Fix CSS layout issues', 'Add dark mode support', 'Implement drag and drop',
      'Create email templates', 'Add webhook support', 'Build audit log viewer',
      'Fix pagination edge cases', 'Add bulk import feature', 'Implement SSO integration',
      'Create API client SDK', 'Add performance monitoring', 'Build CI/CD pipeline',
      'Fix race condition in queue', 'Add input validation', 'Implement feature flags',
      'Create data migration tool', 'Add error boundary', 'Build status page',
      'Fix mobile responsiveness', 'Add keyboard shortcuts', 'Implement undo/redo',
      'Create test fixtures', 'Add accessibility audit', 'Build deployment scripts',
      'Fix date parsing bug', 'Add multi-language support', 'Implement retry logic',
      'Create component library', 'Add code splitting', 'Build monitoring alerts',
      'Fix session management', 'Add two-factor auth', 'Implement cache invalidation',
      'Create seed data generator', 'Add API versioning', 'Build rollback mechanism',
      'Fix concurrent writes', 'Add request tracing', 'Implement graceful shutdown',
    ];

    const now = Date.now();
    const DAY = 24 * 60 * 60 * 1000;

    for (let i = 0; i < TASK_COUNT; i++) {
      await manager.query('UPDATE project SET task_sequence = task_sequence + 1 WHERE id = ?', [project.id]);
      const row = (await manager.query('SELECT task_sequence AS n FROM project WHERE id = ?', [project.id])) as Array<{ n: number }>;
      const taskNumber = row[0]?.n ?? i + 1;

      const colIdx = i % 4;
      const lcStatus = lifecycleStatuses[i % lifecycleStatuses.length];
      const isDone = lcStatus === LifecycleStepKey.Done;
      const isActive = lcStatus !== null && !isDone;
      const hasDueDate = i % 3 !== 2;
      const dueDate = hasDueDate ? new Date(now + ((i % 10) - 5) * DAY) : null;
      const startDate = i % 2 === 0 ? new Date(now - (10 + i) * DAY) : null;
      const estimate = i % 4 === 0 ? 0 : (30 + i * 15) % 480;

      const task = await manager.save(Task, manager.create(Task, {
        projectId: project.id, boardColumnId: cols[colIdx].id, taskNumber,
        title: taskTitles[i % taskTitles.length], type: types[i % types.length],
        priority: priorities[i % priorities.length],
        assigneeId: i % 5 === 0 ? null : allUsers[i % 3].id,
        creatorId: users.sara.id, position: i * 1000 + 1000,
        overallStatus: isDone ? TaskOverallStatus.Done : isActive ? TaskOverallStatus.Active : TaskOverallStatus.Todo,
        lifecycleStatus: lcStatus, dueDate, originalDueDate: dueDate, startDate, originalStartDate: startDate,
        estimatedTotalMinutes: estimate,
        externalSource: SEED_SOURCE, externalId: `seed-large-task-${i + 1}`,
      }));

      if (labels.length > 0) {
        await manager.save(TaskLabel, manager.create(TaskLabel, { taskId: task.id, labelId: labels[i % labels.length].id }));
      }

      if (types[i % types.length] !== TaskType.Epic) {
        await this.lifecycle.initializeLifecycle(manager, task);

        if (lcStatus) {
          const steps = await manager.find(TaskLifecycleStep, { where: { taskId: task.id }, order: { position: 'ASC' } });
          const targetIdx = LIFECYCLE_STEP_ORDER.indexOf(lcStatus);
          for (const step of steps) {
            const stepIdx = LIFECYCLE_STEP_ORDER.indexOf(step.stepKey);
            if (stepIdx < targetIdx) {
              step.status = LifecycleStepStatus.Done;
              step.timeSpentMinutes = 30 + stepIdx * 10;
            } else if (stepIdx === targetIdx) {
              step.status = lcStatus === LifecycleStepKey.Done ? LifecycleStepStatus.Done : LifecycleStepStatus.Active;
              step.enteredAt = new Date(now - DAY);
            }
            await manager.save(TaskLifecycleStep, step);
          }
        }
      }

      if (i % 5 === 0 && i < 40) {
        const dur = 30 + (i * 7) % 120;
        const entryStart = new Date(now - (3 + i) * DAY);
        await manager.save(TimeEntry, manager.create(TimeEntry, {
          taskId: task.id, userId: allUsers[i % 3].id,
          lifecycleStepKey: LifecycleStepKey.Development,
          description: `Work on ${taskTitles[i % taskTitles.length].toLowerCase()}`,
          startTime: entryStart, endTime: new Date(entryStart.getTime() + dur * 60 * 1000),
          durationMinutes: dur, isManual: false,
          externalSource: SEED_SOURCE, externalId: `seed-large-time-${i + 1}`,
        }));
      }
    }

    const extraLabels = [
      { name: 'urgent-fix', color: '#EF4444' }, { name: 'performance', color: '#F97316' },
      { name: 'security', color: '#EAB308' }, { name: 'documentation', color: '#22C55E' },
      { name: 'testing', color: '#06B6D4' }, { name: 'infrastructure', color: '#8B5CF6' },
      { name: 'design', color: '#EC4899' }, { name: 'mobile', color: '#14B8A6' },
    ];
    for (const l of extraLabels) {
      await manager.save(Label, manager.create(Label, {
        workspaceId: workspace.id, name: l.name, color: l.color,
        externalSource: SEED_SOURCE, externalId: `seed-label-${l.name}`,
      }));
    }

    this.logger.log(`Seeded ${TASK_COUNT} tasks in PLAT project`);
  }

  /**
   * Seed time entries + task dates covering the last 21 days so the Daily
   * Standup view has meaningful data regardless of which date the reviewer
   * opens. Each user has:
   *   - A role-appropriate catalogue of step keys + canned descriptions.
   *   - Weekday activity (2–4 entries, 90–200 min/day) with occasional
   *     lighter Saturdays and zero-activity Sundays (realistic pattern).
   *   - Today + yesterday richer so the default standup view shows multiple
   *     entries and distinct descriptions.
   *   - One task pinned to due today (→ `todayTasks`) and one task pinned 3
   *     days in the past + still Active (→ `overdueTasks`).
   *
   * Deterministic: uses a seeded LCG so re-runs produce identical data.
   */
  private async seedStandupFixtures(
    manager: EntityManager,
    users: { sara: User; ahmed: User; khaled: User },
  ): Promise<void> {
    this.logger.log('Seeding standup fixtures (3 weeks of time entries + due dates)…');

    const DAYS_BACK = 21;
    const startOfToday = new Date();
    startOfToday.setHours(9, 0, 0, 0);

    const MIN = 60 * 1000;

    // Deterministic PRNG so fixture is stable across seeds.
    let seed = 0x51ed;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) & 0xffffffff;
      return ((seed >>> 0) % 10000) / 10000;
    };
    const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
    const between = (lo: number, hi: number) => Math.floor(lo + rand() * (hi - lo + 1));

    type Catalogue = {
      stepKey: LifecycleStepKey;
      descriptions: readonly string[];
    };

    const saraCatalogue: readonly Catalogue[] = [
      { stepKey: LifecycleStepKey.Design, descriptions: [
        'Wireframing onboarding flow',
        'Iterate on component library proposals',
        'Research accessibility patterns for modals',
        'Mock up settings page redesign',
        'High-fidelity designs for notification preferences',
        'Explore dashboard widget layouts',
      ] },
      { stepKey: LifecycleStepKey.Research, descriptions: [
        'User interviews round-up: onboarding friction',
        'Competitor audit: dashboards and filtering',
        'Review accessibility audit findings',
      ] },
      { stepKey: LifecycleStepKey.FixDesignComments, descriptions: [
        'Address design review feedback on settings',
        'Refine colour tokens from review session',
      ] },
    ];

    const khaledCatalogue: readonly Catalogue[] = [
      { stepKey: LifecycleStepKey.Development, descriptions: [
        'Implement auth middleware refactor',
        'Wire up caching layer',
        'Migrate to new DB schema',
        'Add rate limiter config',
        'Build admin panel shell',
        'Fix race condition in queue',
        'Add unit tests for service',
        'Optimize database queries',
        'Implement feature flag catalogue',
      ] },
      { stepKey: LifecycleStepKey.FixReviewComments, descriptions: [
        'Address PR feedback on rate limiter',
        'Rework caching invalidation per review',
      ] },
      { stepKey: LifecycleStepKey.PrReview, descriptions: [
        'Peer review on admin panel PR',
      ] },
    ];

    const ahmedCatalogue: readonly Catalogue[] = [
      { stepKey: LifecycleStepKey.PrReview, descriptions: [
        'PR review for auth middleware',
        'PR review for caching layer',
        'PR review for rate limiter tests',
        'PR review for admin panel shell',
        'PR review for feature flag catalogue',
      ] },
      { stepKey: LifecycleStepKey.DesignReview, descriptions: [
        'Design review for notification prefs',
        'Design review for settings redesign',
      ] },
      { stepKey: LifecycleStepKey.Development, descriptions: [
        'Pair with Khaled on rate limiter edge cases',
        'Write integration tests for caching layer',
      ] },
    ];

    const catalogues: Record<number, readonly Catalogue[]> = {
      [users.sara.id]: saraCatalogue,
      [users.khaled.id]: khaledCatalogue,
      [users.ahmed.id]: ahmedCatalogue,
    };

    const userList: User[] = [users.sara, users.khaled, users.ahmed];

    // All PLAT tasks, filtered per user (must be assigned + not Done).
    const allPlatTasks = await manager.find(Task, {
      where: { externalSource: SEED_SOURCE },
      order: { id: 'ASC' },
    });
    const platTasks = allPlatTasks.filter((t) => t.externalId?.startsWith('seed-large-task-'));

    let entrySeq = 0;
    const timeEntries: TimeEntry[] = [];

    for (const user of userList) {
      const userTasks = platTasks.filter(
        (t) => t.assigneeId === user.id && t.overallStatus !== TaskOverallStatus.Done,
      );
      if (userTasks.length === 0) continue;

      const catalogue = catalogues[user.id];

      // Pin today + overdue tasks (drives todayTasks / overdueTasks).
      const todayTask = userTasks[0];
      const overdueTask = userTasks[1] ?? userTasks[0];

      const todayDue = new Date(startOfToday);
      todayDue.setHours(17, 0, 0, 0);
      await manager.update(Task, todayTask.id, {
        dueDate: todayDue,
        originalDueDate: todayDue,
        overallStatus: TaskOverallStatus.Active,
      });

      if (overdueTask.id !== todayTask.id) {
        const overdueDate = new Date(startOfToday);
        overdueDate.setDate(overdueDate.getDate() - 3);
        await manager.update(Task, overdueTask.id, {
          dueDate: overdueDate,
          originalDueDate: overdueDate,
          overallStatus: TaskOverallStatus.Active,
        });
      }

      // Walk back DAYS_BACK days; skip Sundays entirely, make Saturdays light.
      for (let d = 0; d < DAYS_BACK; d++) {
        const dayStart = new Date(startOfToday);
        dayStart.setDate(dayStart.getDate() - d);
        const dow = dayStart.getDay(); // 0 = Sunday

        if (dow === 0) continue; // rest day

        // Entry count: today + yesterday are richer; Saturdays lighter.
        let entryCount: number;
        if (d === 0) entryCount = between(3, 4);
        else if (d === 1) entryCount = between(2, 3);
        else if (dow === 6) entryCount = rand() < 0.5 ? 0 : between(1, 2); // Saturday
        else entryCount = between(2, 3);

        if (entryCount === 0) continue;

        let offsetMin = between(0, 30);
        for (let e = 0; e < entryCount; e++) {
          const cat = pick(catalogue);
          const description = pick(cat.descriptions);
          const durationMin = between(25, 90);
          const attachTo = userTasks[(entrySeq + e) % userTasks.length];
          const start = new Date(dayStart.getTime() + offsetMin * MIN);
          const end = new Date(start.getTime() + durationMin * MIN);

          entrySeq += 1;
          timeEntries.push(
            manager.create(TimeEntry, {
              taskId: attachTo.id,
              userId: user.id,
              lifecycleStepKey: cat.stepKey,
              description,
              startTime: start,
              endTime: end,
              durationMinutes: durationMin,
              isManual: false,
              externalSource: SEED_SOURCE,
              externalId: `seed-standup-time-${entrySeq}`,
            }),
          );

          offsetMin += durationMin + between(5, 20); // gap between entries
        }
      }
    }

    // Bulk insert — cheaper than individual saves.
    if (timeEntries.length > 0) {
      await manager.save(TimeEntry, timeEntries);
    }

    this.logger.log(
      `Seeded ${entrySeq} standup time entries across ${userList.length} users over ${DAYS_BACK} days`,
    );
  }
}
