import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '@/data-service/entities/user/user.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Board } from '@/data-service/entities/board/board.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Label } from '@/data-service/entities/label/label.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskLabel } from '@/data-service/entities/task/task-label.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import {
  DesignStatus,
  DevStatus,
  PhaseType,
  TaskDoneStatus,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
  WorkspaceRole,
} from '@/common/enums/domain.enums';
import { TaskLifecycleService } from '@/apps/tasks/task-lifecycle.service';

const SEED_SOURCE = 'seed';

/**
 * Dev seed — idempotent. Rows are tagged with external_source='seed'
 * and stable external_ids so repeated runs update instead of duplicate.
 *
 * Contents (per ARCHITECTURE.md §14):
 *   3 users (Sara designer / Ahmed reviewer / Khaled developer)
 *   1 workspace "FlowPilot Team" (Sara=Owner, others=Member)
 *   1 project "Demo Project" (key=DEMO) with default Kanban board
 *   2 labels: frontend, backend
 *   8 tasks across varied phase states + 1 epic
 *   A running timer for Khaled on DEMO-5, a closed entry on DEMO-4
 */
@Injectable()
export class SeederService {
  private readonly logger = new Logger(SeederService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly lifecycle: TaskLifecycleService,
  ) {}

  async run(): Promise<{ created: boolean }> {
    return this.dataSource.transaction(async (manager) => {
      // Short-circuit: if workspace already exists, treat as idempotent update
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
      await this.seedMembers(manager, workspace, users);
      const project = await this.seedProject(manager, workspace, users.sara.id);
      const board = await this.seedBoard(manager, project.id);
      const columns = await this.seedColumns(manager, board.id);
      const labels = await this.seedLabels(manager, workspace.id);
      const tasks = await this.seedTasks(manager, project, columns, labels, users);
      await this.seedTimeEntries(manager, tasks, users);

      this.logger.log('Seed complete');
      return { created: true };
    });
  }

  // ----------------------------------------------------------------
  // Helpers
  // ----------------------------------------------------------------
  private async seedUsers(manager: EntityManager) {
    const sara = await this.upsertUser(manager, {
      id: 'seed-user-sara',
      email: 'sara@flowpilot.local',
      firstName: 'Sara',
      lastName: 'Designer',
    });
    const ahmed = await this.upsertUser(manager, {
      id: 'seed-user-ahmed',
      email: 'ahmed@flowpilot.local',
      firstName: 'Ahmed',
      lastName: 'Reviewer',
    });
    const khaled = await this.upsertUser(manager, {
      id: 'seed-user-khaled',
      email: 'khaled@flowpilot.local',
      firstName: 'Khaled',
      lastName: 'Developer',
    });
    return { sara, ahmed, khaled };
  }

  private async upsertUser(
    manager: EntityManager,
    data: { id: string; email: string; firstName: string; lastName: string },
  ): Promise<User> {
    const existing = await manager.findOne(User, {
      where: { externalSource: SEED_SOURCE, externalId: data.id },
    });
    if (existing) return existing;
    return manager.save(
      User,
      manager.create(User, {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        isActive: true,
        externalSource: SEED_SOURCE,
        externalId: data.id,
      }),
    );
  }

  private async seedWorkspace(manager: EntityManager, users: { sara: User }): Promise<Workspace> {
    return manager.save(
      Workspace,
      manager.create(Workspace, {
        name: 'FlowPilot Team',
        description: 'Default workspace for dogfooding',
        slug: 'flowpilot-team',
        color: '#6366F1',
        ownerId: users.sara.id,
        externalSource: SEED_SOURCE,
        externalId: 'seed-ws-1',
      }),
    );
  }

  private async seedMembers(
    manager: EntityManager,
    workspace: Workspace,
    users: { sara: User; ahmed: User; khaled: User },
  ) {
    await manager.save(WorkspaceMember, [
      manager.create(WorkspaceMember, {
        workspaceId: workspace.id,
        userId: users.sara.id,
        role: WorkspaceRole.Owner,
      }),
      manager.create(WorkspaceMember, {
        workspaceId: workspace.id,
        userId: users.ahmed.id,
        role: WorkspaceRole.Member,
      }),
      manager.create(WorkspaceMember, {
        workspaceId: workspace.id,
        userId: users.khaled.id,
        role: WorkspaceRole.Member,
      }),
    ]);
  }

  private async seedProject(
    manager: EntityManager,
    workspace: Workspace,
    creatorId: number,
  ): Promise<Project> {
    return manager.save(
      Project,
      manager.create(Project, {
        workspaceId: workspace.id,
        name: 'Demo Project',
        description: 'A spread of tasks in various lifecycle states',
        key: 'DEMO',
        color: '#3B82F6',
        createdById: creatorId,
        taskSequence: 0,
        externalSource: SEED_SOURCE,
        externalId: 'seed-proj-1',
      }),
    );
  }

  private async seedBoard(manager: EntityManager, projectId: number): Promise<Board> {
    const board = await manager.save(
      Board,
      manager.create(Board, { projectId, name: 'Kanban', isDefault: true }),
    );
    await manager.update(Project, { id: projectId }, { defaultBoardId: board.id });
    return board;
  }

  private async seedColumns(manager: EntityManager, boardId: number): Promise<BoardColumn[]> {
    return manager.save(
      BoardColumn,
      [
        { name: 'Backlog', color: '#94A3B8', position: 0 },
        { name: 'In Progress', color: '#3B82F6', position: 1 },
        { name: 'Review', color: '#F59E0B', position: 2 },
        { name: 'Done', color: '#10B981', position: 3 },
      ].map((c) => manager.create(BoardColumn, { boardId, ...c })),
    );
  }

  private async seedLabels(manager: EntityManager, workspaceId: number): Promise<Label[]> {
    return manager.save(
      Label,
      [
        { name: 'frontend', color: '#3B82F6' },
        { name: 'backend', color: '#10B981' },
      ].map((l) =>
        manager.create(Label, {
          workspaceId,
          name: l.name,
          color: l.color,
          externalSource: SEED_SOURCE,
          externalId: `seed-label-${l.name}`,
        }),
      ),
    );
  }

  private async seedTasks(
    manager: EntityManager,
    project: Project,
    columns: BoardColumn[],
    labels: Label[],
    users: { sara: User; ahmed: User; khaled: User },
  ): Promise<Task[]> {
    const backlog = columns[0];
    const inProgress = columns[1];
    const review = columns[2];
    const done = columns[3];

    const specs: Array<{
      external: string;
      title: string;
      type: TaskType;
      priority: TaskPriority;
      column: BoardColumn;
      designStatus: DesignStatus;
      devStatus: DevStatus;
      overallStatus: TaskOverallStatus;
      doneStatus?: TaskDoneStatus;
    }> = [
      {
        external: 'seed-task-1',
        title: 'Set up project repo + CI',
        type: TaskType.Task,
        priority: TaskPriority.Medium,
        column: backlog,
        designStatus: DesignStatus.Idle,
        devStatus: DevStatus.Idle,
        overallStatus: TaskOverallStatus.Todo,
      },
      {
        external: 'seed-task-2',
        title: 'Design login screen',
        type: TaskType.Task,
        priority: TaskPriority.High,
        column: inProgress,
        designStatus: DesignStatus.Design,
        devStatus: DevStatus.Idle,
        overallStatus: TaskOverallStatus.Active,
      },
      {
        external: 'seed-task-3',
        title: 'Fix double-submit on checkout',
        type: TaskType.Bug,
        priority: TaskPriority.Urgent,
        column: review,
        designStatus: DesignStatus.DesignReview,
        devStatus: DevStatus.Idle,
        overallStatus: TaskOverallStatus.Active,
      },
      {
        external: 'seed-task-4',
        title: 'Build notification service',
        type: TaskType.Task,
        priority: TaskPriority.Medium,
        column: inProgress,
        designStatus: DesignStatus.Completed,
        devStatus: DevStatus.Development,
        overallStatus: TaskOverallStatus.Active,
      },
      {
        external: 'seed-task-5',
        title: 'Add search to task list',
        type: TaskType.Task,
        priority: TaskPriority.High,
        column: review,
        designStatus: DesignStatus.Completed,
        devStatus: DevStatus.PrReviewAndTest,
        overallStatus: TaskOverallStatus.Active,
      },
      {
        external: 'seed-task-6',
        title: 'Upgrade Node to 22 LTS',
        type: TaskType.Task,
        priority: TaskPriority.Low,
        column: done,
        designStatus: DesignStatus.Completed,
        devStatus: DevStatus.Completed,
        overallStatus: TaskOverallStatus.Done,
        doneStatus: TaskDoneStatus.PendingDeployment,
      },
      {
        external: 'seed-task-7',
        title: 'Deploy v0.1 to staging',
        type: TaskType.Task,
        priority: TaskPriority.Medium,
        column: done,
        designStatus: DesignStatus.Completed,
        devStatus: DevStatus.Completed,
        overallStatus: TaskOverallStatus.Done,
        doneStatus: TaskDoneStatus.Completed,
      },
      {
        external: 'seed-task-8',
        title: 'Billing module (epic)',
        type: TaskType.Epic,
        priority: TaskPriority.High,
        column: backlog,
        designStatus: DesignStatus.Idle,
        devStatus: DevStatus.Idle,
        overallStatus: TaskOverallStatus.Todo,
      },
    ];

    const created: Task[] = [];
    for (const spec of specs) {
      await manager.query('UPDATE project SET task_sequence = task_sequence + 1 WHERE id = ?', [project.id]);
      const row = (await manager.query('SELECT task_sequence AS n FROM project WHERE id = ?', [
        project.id,
      ])) as Array<{ n: number }>;
      const taskNumber = row[0]?.n ?? 1;

      const task = await manager.save(
        Task,
        manager.create(Task, {
          projectId: project.id,
          boardColumnId: spec.column.id,
          taskNumber,
          title: spec.title,
          type: spec.type,
          priority: spec.priority,
          creatorId: users.sara.id,
          position: created.length * 1000 + 1000,
          overallStatus: spec.overallStatus,
          doneStatus: spec.doneStatus ?? null,
          externalSource: SEED_SOURCE,
          externalId: spec.external,
        }),
      );

      // Random label for flavor
      if (created.length % 2 === 0) {
        await manager.save(
          TaskLabel,
          manager.create(TaskLabel, { taskId: task.id, labelId: labels[0].id }),
        );
      } else {
        await manager.save(
          TaskLabel,
          manager.create(TaskLabel, { taskId: task.id, labelId: labels[1].id }),
        );
      }

      // For non-epic: create phases + force them to the target statuses
      if (spec.type !== TaskType.Epic) {
        await this.lifecycle.initializePhases(manager, task);

        // Set phase statuses directly (bypassing transition validation — we're seeding)
        const phases = await manager.find(TaskPhase, { where: { taskId: task.id } });
        for (const phase of phases) {
          if (phase.phaseType === PhaseType.Design) {
            phase.status = spec.designStatus;
          } else {
            phase.status = spec.devStatus;
          }
          if (phase.status !== DesignStatus.Idle && phase.status !== DevStatus.Idle) {
            phase.startedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
          }
          if (phase.status === DesignStatus.Completed || phase.status === DevStatus.Completed) {
            phase.completedAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
          }
          await manager.save(TaskPhase, phase);
        }
      }

      created.push(task);
    }

    return created;
  }

  private async seedTimeEntries(
    manager: EntityManager,
    tasks: Task[],
    users: { khaled: User },
  ) {
    const demo4 = tasks[3];
    const demo5 = tasks[4];
    const now = Date.now();

    // Closed entry on DEMO-4 (90 minutes, 2 days ago)
    const start1 = new Date(now - 2 * 24 * 60 * 60 * 1000);
    const end1 = new Date(start1.getTime() + 90 * 60 * 1000);
    await manager.save(
      TimeEntry,
      manager.create(TimeEntry, {
        taskId: demo4.id,
        userId: users.khaled.id,
        description: 'Initial implementation',
        startTime: start1,
        endTime: end1,
        durationMinutes: 90,
        isManual: false,
        externalSource: SEED_SOURCE,
        externalId: 'seed-time-1',
      }),
    );

    // Running timer on DEMO-5 (started 30min ago, still running)
    await manager.save(
      TimeEntry,
      manager.create(TimeEntry, {
        taskId: demo5.id,
        userId: users.khaled.id,
        description: 'Addressing PR feedback',
        startTime: new Date(now - 30 * 60 * 1000),
        endTime: null,
        durationMinutes: null,
        isManual: false,
        externalSource: SEED_SOURCE,
        externalId: 'seed-time-2',
      }),
    );
  }
}
