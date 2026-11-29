import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, In } from 'typeorm';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { Workflow } from '@/data-service/entities/workflow/workflow.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { BoardColumn } from '@/data-service/entities/board/board-column.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { SquadRole } from '@/common/enums/domain.enums';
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
  DemoUser,
  STAGE_COLUMN,
  STAGE_STEP,
} from './demo-data';

const DAY_MS = 24 * 60 * 60 * 1000;
const GENERAL_SPACE = 'General';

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
    const demoWorkspace = await this.dataSource.getRepository(Workspace).findOneBy({ slug: DEMO_WORKSPACE.slug });
    const lastDemoTask = DEMO_TASKS[DEMO_TASKS.length - 1];
    const seedFinished = demoWorkspace
      ? await this.dataSource.getRepository(Task).exists({
          where: { title: lastDemoTask.title, project: { workspaceId: demoWorkspace.id } },
        })
      : false;
    if (seedFinished) {
      this.logger.log('Demo data already present — skipping seed. Run `npm run db:reset` for a fresh copy.');
      return { created: false };
    }
    const demoUserCount = await this.dataSource.getRepository(User).count({ where: { email: In(DEMO_USERS.map((u) => u.email)) } });
    if (demoWorkspace || demoUserCount > 0) {
      throw new Error('Demo data is only partly present (an earlier seed failed). Run `npm run db:reset`, then seed again.');
    }
    if ((await this.dataSource.getRepository(Workspace).count()) > 0) {
      this.logger.log('Database already holds other workspaces — skipping demo seed.');
      return { created: false };
    }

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
    const stepUuid = new Map(steps.map((s) => [s.name, s.uuid]));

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
      });

      const stepName = STAGE_STEP[t.stage];
      if (stepName) await this.tasks.transitionLifecycle(task.uuid, stepUuid.get(stepName)!);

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

    this.logger.log(
      `Demo data created: ${DEMO_USERS.length} users, ${DEMO_PROJECTS.length} projects, ${DEMO_TASKS.length} tasks`,
    );
    return { created: true };
  }
}
