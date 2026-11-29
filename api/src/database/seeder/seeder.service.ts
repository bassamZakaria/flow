import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { TaskLifecycleStep } from '@/data-service/entities/task/task-lifecycle-step.entity';
import { SquadRole, TaskOverallStatus } from '@/common/enums/domain.enums';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { SpacesService } from '@/apps/spaces/spaces.service';
import { ProjectsService } from '@/apps/projects/projects.service';
import { SquadsService } from '@/apps/squads/squads.service';
import { TasksService } from '@/apps/tasks/tasks.service';
import { TimeTrackingService } from '@/apps/time-tracking/time-tracking.service';
import {
  DEMO_PROJECTS,
  DEMO_SPACES,
  DEMO_SQUAD,
  DEMO_TASKS,
  DEMO_USERS,
  DEMO_WORKSPACE,
  DemoStage,
  DemoUser,
  STAGE_COLUMN,
  STAGE_STEP,
} from './demo-data';

const DAY_MS = 24 * 60 * 60 * 1000;
const GENERAL_SPACE = 'General';
const STEP_ESTIMATE_MINUTES = 90;
const IN_FLIGHT_STAGES = new Set([DemoStage.Design, DemoStage.Development, DemoStage.Review]);

@Injectable()
export class SeederService {
  private readonly logger = new Logger(SeederService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly workspaces: WorkspacesService,
    private readonly spaces: SpacesService,
    private readonly projects: ProjectsService,
    private readonly squads: SquadsService,
    private readonly tasks: TasksService,
    private readonly timeTracking: TimeTrackingService,
  ) {}

  async run(): Promise<{ created: boolean }> {
    const hasData =
      (await this.dataSource.getRepository(User).count({ withDeleted: true })) > 0 ||
      (await this.dataSource.getRepository(Workspace).count({ withDeleted: true })) > 0;
    if (hasData) {
      this.logger.log('Database already has users or workspaces — skipping demo seed. Run `npm run db:reset` for a fresh demo.');
      return { created: false };
    }
    try {
      await this.seed();
    } catch (err) {
      // Safe only because seeding starts from empty user and workspace tables: everything they reference is demo data.
      await this.dataSource
        .query('TRUNCATE "workspace", "user" CASCADE')
        .catch((cleanupErr) => this.logger.error(`Cleanup after failed seed also failed: ${cleanupErr}`));
      throw err;
    }
    this.logger.log(
      `Demo data created: ${DEMO_USERS.length} users, ${DEMO_PROJECTS.length} projects, ${DEMO_TASKS.length} tasks`,
    );
    return { created: true };
  }

  private async seed(): Promise<void> {
    const userUuid = new Map<DemoUser, string>();
    for (const u of DEMO_USERS) {
      const user = await this.users.create({ email: u.email, firstName: u.firstName, lastName: u.lastName });
      userUuid.set(u.key, user.uuid);
    }
    const uuidOf = (key: DemoUser) => userUuid.get(key)!;
    await this.dataSource
      .getRepository(User)
      .update({ email: DEMO_USERS[0].email }, { isSystemAdmin: true });

    const workspace = await this.workspaces.create({ ...DEMO_WORKSPACE, ownerUuid: uuidOf(DemoUser.Alex) });
    for (const u of DEMO_USERS.filter((x) => x.key !== DemoUser.Alex)) {
      await this.workspaces.addMember(workspace.uuid, { userUuid: uuidOf(u.key), role: u.role });
    }

    const { items } = await this.spaces.listForWorkspace(workspace.uuid, { page: 1, pageSize: 50, skip: 0, take: 50 });
    const general = items.find((s) => s.name === GENERAL_SPACE)!;
    const spaceUuid = new Map<string, string>();
    spaceUuid.set(DEMO_SPACES.product, (await this.spaces.update(general.uuid, { name: DEMO_SPACES.product })).uuid);
    spaceUuid.set(
      DEMO_SPACES.engineering,
      (await this.spaces.create({ workspaceUuid: workspace.uuid, name: DEMO_SPACES.engineering })).uuid,
    );

    const squad = await this.squads.create({
      workspaceUuid: workspace.uuid,
      name: DEMO_SQUAD.name,
      description: DEMO_SQUAD.description,
    });
    await this.squads.addMember(squad.uuid, { userUuid: uuidOf(DEMO_SQUAD.leadKey), role: SquadRole.Lead });
    for (const key of DEMO_SQUAD.memberKeys) {
      await this.squads.addMember(squad.uuid, { userUuid: uuidOf(key) });
    }

    const workflow = await this.dataSource
      .getRepository(Workflow)
      .findOneOrFail({ where: { workspaceId: workspace.id, isSystem: true } });
    const steps = await this.dataSource
      .getRepository(WorkflowStep)
      .find({ where: { workflowVersionId: workflow.currentVersionId! } });
    const stepByName = new Map(steps.map((s) => [s.name, s]));

    const projectInfo = new Map<string, { uuid: string; columns: Map<string, string> }>();
    for (const p of DEMO_PROJECTS) {
      const created = await this.projects.create({
        workspaceUuid: workspace.uuid,
        spaceUuid: spaceUuid.get(p.space)!,
        name: p.name,
        description: p.description,
        color: p.color,
        key: p.key,
        createdByUuid: uuidOf(DemoUser.Alex),
      });
      const project = await this.dataSource.getRepository(Project).findOneByOrFail({ uuid: created.uuid });
      const columns = await this.dataSource
        .getRepository(BoardColumn)
        .find({ where: { boardId: project.defaultBoardId! } });
      projectInfo.set(p.key, { uuid: project.uuid, columns: new Map(columns.map((c) => [c.name, c.uuid])) });
    }

    const now = Date.now();
    let taskIndex = 0;
    for (const t of DEMO_TASKS) {
      const project = projectInfo.get(t.project)!;
      const task = await this.tasks.create({
        projectUuid: project.uuid,
        boardColumnUuid: project.columns.get(STAGE_COLUMN[t.stage]),
        title: t.title,
        description: t.description,
        priority: t.priority,
        assigneeUuid: uuidOf(t.assignee),
        creatorUuid: uuidOf(DemoUser.Alex),
        dueDate: new Date(now + t.dueInDays * DAY_MS),
        lifecycleSteps: steps.map((s) => ({
          stepUuid: s.uuid,
          assigneeUuids: [uuidOf(t.assignee)],
          ...(s.behaviorKind === WorkflowStepBehavior.Gate ? {} : { estimatedMinutes: STEP_ESTIMATE_MINUTES }),
        })),
      });

      const step = STAGE_STEP[t.stage] ? stepByName.get(STAGE_STEP[t.stage]!)! : null;
      if (step) await this.tasks.transitionLifecycle(task.uuid, step.uuid);
      if (step && IN_FLIGHT_STAGES.has(t.stage)) {
        const row = await this.dataSource
          .getRepository(TaskLifecycleStep)
          .findOneByOrFail({ task: { uuid: task.uuid }, workflowStepId: step.id });
        await this.tasks.startLifecycleStep(row.uuid);
        await this.tasks.update(task.uuid, { overallStatus: TaskOverallStatus.Active });
      }

      if (t.comment) {
        await this.tasks.addComment(task.uuid, { content: `<p>${t.comment.text}</p>`, authorUuid: uuidOf(t.comment.author) });
      }
      if (t.loggedMinutes) {
        const start = new Date(now - (1 + (taskIndex % 5)) * DAY_MS);
        await this.timeTracking.createManual({
          taskUuid: task.uuid,
          userUuid: uuidOf(t.assignee),
          description: 'Worked on this task',
          startTime: start,
          endTime: new Date(start.getTime() + t.loggedMinutes * 60_000),
        });
      }
      taskIndex++;
    }
  }
}
