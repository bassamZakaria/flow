import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, Repository } from 'typeorm';
import { StandupReport } from '@/data-service/entities/activity/standup-report.entity';
import { StandupManualEntry } from '@/data-service/entities/activity/standup-manual-entry.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { LifecycleStepKey } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

export interface MemberStandupData {
  user: { uuid: string; firstName: string; lastName: string; email: string };
  totalMinutes: number;
  entries: Array<{ taskTitle: string; taskNumber: number; projectKey: string; durationMinutes: number; description: string | null }>;
  activeTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; status: string; priority: string; dueDate: string | null; estimatedMinutes: number; assigneeId: number | null }>;
  overdueTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  todayTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  missingDataTasks: Array<{ uuid: string; title: string; missing: string[] }>;
  manualEntry: ManualEntryPayload;
  suggestions: ManualEntryPayload;
}

export interface ManualEntryPayload {
  yesterday: string;
  today: string;
  blockers: string;
}

export interface StandupData {
  reportDate: string;
  dayName: string;
  fullDate: string;
  members: MemberStandupData[];
  totalMinutes: number;
  totalMembers: number;
  totalOverdue: number;
  totalTasksCompleted: number;
}

@Injectable()
export class StandupService {
  constructor(
    @InjectRepository(StandupReport) private readonly reportRepo: Repository<StandupReport>,
    @InjectRepository(StandupManualEntry) private readonly manualRepo: Repository<StandupManualEntry>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskStatusLog) private readonly statusLogRepo: Repository<TaskStatusLog>,
    @InjectRepository(TimeEntry) private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(WorkspaceMember) private readonly memberRepo: Repository<WorkspaceMember>,
    @InjectRepository(Workspace) private readonly workspaceRepo: Repository<Workspace>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async generate(workspaceUuid: string, date: string): Promise<StandupData> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);

    const members = await this.memberRepo.find({
      where: { workspaceId: workspace!.id },
      relations: { user: true },
    });

    const dayStart = new Date(date + 'T00:00:00');
    const dayEnd = new Date(date + 'T23:59:59.999');
    const dayName = dayStart.toLocaleDateString('en-US', { weekday: 'long' });
    const fullDate = dayStart.toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });

    // Get all tasks + time entries for all projects in this workspace
    const allTasks = await this.taskRepo
      .createQueryBuilder('t')
      .leftJoin('t.project', 'p')
      .leftJoinAndSelect('t.assignee', 'assignee')
      .addSelect(['p.key', 'p.workspaceId'])
      .where('p.workspace_id = :wid', { wid: workspace!.id })
      .getMany();

    // Time entries for the target day
    const dayEntries = await this.entryRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.task', 'task')
      .leftJoin('task.project', 'p')
      .addSelect(['p.key'])
      .where('e.start_time >= :from AND e.start_time <= :to', {
        from: dayStart.toISOString(),
        to: dayEnd.toISOString(),
      })
      .getMany();

    // Prior-day window used to infer "what I did yesterday" (wraps Sunday -> Friday)
    const prevStart = new Date(dayStart);
    const dayOfWeek = dayStart.getDay();
    const backDays = dayOfWeek === 1 ? 3 : dayOfWeek === 0 ? 2 : 1;
    prevStart.setDate(prevStart.getDate() - backDays);
    prevStart.setHours(0, 0, 0, 0);
    const prevEnd = new Date(dayStart);
    prevEnd.setMilliseconds(-1);

    const prevEntries = await this.entryRepo
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.task', 'task')
      .leftJoin('task.project', 'p')
      .addSelect(['p.key'])
      .where('e.start_time >= :from AND e.start_time <= :to', {
        from: prevStart.toISOString(),
        to: prevEnd.toISOString(),
      })
      .getMany();

    const prevTransitions = await this.statusLogRepo.find({
      where: { changedAt: Between(prevStart, prevEnd) },
      relations: { task: true, actor: true },
    });

    const savedManual = await this.manualRepo.find({
      where: { workspaceId: workspace!.id, reportDate: date },
    });

    const now = new Date();
    const memberData: MemberStandupData[] = members.map((m) => {
      const user = m.user;
      const userEntries = dayEntries.filter((e) => e.userId === user.id);
      const totalMinutes = userEntries.reduce((s, e) => s + (e.durationMinutes ?? 0), 0);

      const entries = userEntries.map((e) => ({
        taskTitle: e.task?.title ?? 'Unknown',
        taskNumber: (e.task as Task & { taskNumber: number })?.taskNumber ?? 0,
        projectKey: (e.task as unknown as { project?: { key: string } })?.project?.key ?? '',
        durationMinutes: e.durationMinutes ?? 0,
        description: e.description ?? null,
      }));

      // Tasks assigned to this user
      const userTasks = allTasks.filter((t) => t.assigneeId === user.id);

      const activeTasks = userTasks
        .filter((t) => t.overallStatus === 'ACTIVE')
        .map((t) => ({
          uuid: t.uuid,
          title: t.title,
          taskNumber: t.taskNumber,
          projectKey: (t as unknown as { project?: { key: string } })?.project?.key ?? '',
          status: t.overallStatus,
          priority: t.priority,
          dueDate: t.dueDate ? (t.dueDate as Date).toISOString() : null,
          estimatedMinutes: t.estimatedTotalMinutes,
          assigneeId: t.assigneeId ?? null,
        }));

      const overdueTasks = userTasks
        .filter((t) => t.dueDate && new Date(t.dueDate) < now && t.overallStatus !== 'DONE' && t.overallStatus !== 'CANCELLED')
        .map((t) => ({
          uuid: t.uuid,
          title: t.title,
          taskNumber: t.taskNumber,
          projectKey: (t as unknown as { project?: { key: string } })?.project?.key ?? '',
          dueDate: (t.dueDate as Date).toISOString(),
        }));

      const todayTasks = userTasks
        .filter((t) => {
          if (!t.dueDate) return false;
          const d = new Date(t.dueDate);
          return d.toDateString() === now.toDateString();
        })
        .map((t) => ({
          uuid: t.uuid,
          title: t.title,
          taskNumber: t.taskNumber,
          projectKey: (t as unknown as { project?: { key: string } })?.project?.key ?? '',
          dueDate: (t.dueDate as Date).toISOString(),
        }));

      const missingDataTasks = userTasks
        .filter((t) => t.overallStatus !== 'DONE' && t.overallStatus !== 'CANCELLED')
        .filter((t) => !t.dueDate || t.estimatedTotalMinutes === 0)
        .map((t) => ({
          uuid: t.uuid,
          title: t.title,
          missing: [
            ...(t.estimatedTotalMinutes === 0 ? ['no estimate'] : []),
            ...(!t.dueDate ? ['no due date'] : []),
          ],
        }));

      const suggestions = this.buildSuggestions({
        userId: user.id,
        prevEntries,
        prevTransitions,
        activeTasks,
        todayTasks,
        overdueTasks,
      });

      const saved = savedManual.find((s) => s.userId === user.id);
      const manualEntry: ManualEntryPayload = saved
        ? { yesterday: saved.yesterday, today: saved.today, blockers: saved.blockers }
        : { yesterday: '', today: '', blockers: '' };

      return {
        user: { uuid: user.uuid, firstName: user.firstName, lastName: user.lastName, email: user.email },
        totalMinutes,
        entries,
        activeTasks,
        overdueTasks,
        todayTasks,
        missingDataTasks,
        manualEntry,
        suggestions,
      };
    });

    const totalMinutes = memberData.reduce((s, m) => s + m.totalMinutes, 0);
    const totalOverdue = memberData.reduce((s, m) => s + m.overdueTasks.length, 0);
    const completedToday = allTasks.filter((t) => t.overallStatus === 'DONE').length;

    return {
      reportDate: date,
      dayName,
      fullDate,
      members: memberData.sort((a, b) => b.totalMinutes - a.totalMinutes),
      totalMinutes,
      totalMembers: members.length,
      totalOverdue,
      totalTasksCompleted: completedToday,
    };
  }

  async saveReport(workspaceUuid: string, date: string, data: StandupData): Promise<StandupReport> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);

    // Upsert by workspace + date
    const existing = await this.reportRepo.findOne({
      where: { workspaceId: workspace!.id, reportDate: date },
    });

    if (existing) {
      existing.content = JSON.stringify(data);
      existing.generatedAt = new Date();
      existing.totalMembers = data.totalMembers;
      existing.totalMinutesLogged = data.totalMinutes;
      existing.totalTasksCompleted = data.totalTasksCompleted;
      existing.totalOverdue = data.totalOverdue;
      return this.reportRepo.save(existing);
    }

    return this.reportRepo.save(
      this.reportRepo.create({
        workspaceId: workspace!.id,
        reportDate: date,
        generatedAt: new Date(),
        content: JSON.stringify(data),
        totalMembers: data.totalMembers,
        totalMinutesLogged: data.totalMinutes,
        totalTasksCompleted: data.totalTasksCompleted,
        totalOverdue: data.totalOverdue,
      }),
    );
  }

  async getHistory(workspaceUuid: string, limit = 30): Promise<StandupReport[]> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);

    return this.reportRepo.find({
      where: { workspaceId: workspace!.id },
      order: { reportDate: 'DESC' },
      take: limit,
    });
  }

  async getReport(uuid: string): Promise<StandupReport & { parsed: StandupData }> {
    const report = await this.reportRepo.findOne({ where: { uuid } });
    if (!report) ExceptionUtility.notFound('StandupReport', uuid);
    return Object.assign(report!, { parsed: JSON.parse(report!.content) });
  }

  async saveManualEntry(
    workspaceUuid: string,
    userUuid: string,
    reportDate: string,
    payload: ManualEntryPayload,
  ): Promise<StandupManualEntry> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);
    const user = await this.userRepo.findOne({ where: { uuid: userUuid } });
    if (!user) ExceptionUtility.notFound('User', userUuid);

    const existing = await this.manualRepo.findOne({
      where: { workspaceId: workspace!.id, userId: user!.id, reportDate },
    });
    if (existing) {
      existing.yesterday = payload.yesterday ?? '';
      existing.today = payload.today ?? '';
      existing.blockers = payload.blockers ?? '';
      return this.manualRepo.save(existing);
    }
    return this.manualRepo.save(
      this.manualRepo.create({
        workspaceId: workspace!.id,
        userId: user!.id,
        reportDate,
        yesterday: payload.yesterday ?? '',
        today: payload.today ?? '',
        blockers: payload.blockers ?? '',
      }),
    );
  }

  private buildSuggestions(ctx: {
    userId: number;
    prevEntries: TimeEntry[];
    prevTransitions: TaskStatusLog[];
    activeTasks: MemberStandupData['activeTasks'];
    todayTasks: MemberStandupData['todayTasks'];
    overdueTasks: MemberStandupData['overdueTasks'];
  }): ManualEntryPayload {
    const userPrevEntries = ctx.prevEntries.filter((e) => e.userId === ctx.userId);
    const yesterdayFromEntries = userPrevEntries
      .map((e) => {
        const projectKey = (e.task as unknown as { project?: { key: string } })?.project?.key ?? '';
        const taskNumber = (e.task as Task & { taskNumber: number })?.taskNumber ?? 0;
        const ref = projectKey && taskNumber ? `${projectKey}-${taskNumber}` : '';
        const title = e.task?.title ?? '';
        return ref ? `- ${ref} ${title}`.trim() : `- ${title}`.trim();
      })
      .filter((l, i, arr) => l.length > 2 && arr.indexOf(l) === i);

    const userTransitions = ctx.prevTransitions.filter((t) => t.actorId === ctx.userId);
    const completedRefs = userTransitions
      .filter((t) => t.toStep === LifecycleStepKey.Done)
      .map((t) => t.task)
      .filter(Boolean)
      .map((t) => `- Completed: ${t!.title}`);

    const yesterdayLines = [...completedRefs, ...yesterdayFromEntries].slice(0, 8);

    const todayLines = [
      ...ctx.todayTasks.map((t) => `- Due today: ${t.projectKey}-${t.taskNumber} ${t.title}`),
      ...ctx.activeTasks
        .filter((t) => !ctx.todayTasks.some((d) => d.uuid === t.uuid))
        .slice(0, 5)
        .map((t) => `- ${t.projectKey}-${t.taskNumber} ${t.title}`),
    ].slice(0, 8);

    const blockerLines = ctx.overdueTasks
      .slice(0, 5)
      .map((t) => `- Overdue: ${t.projectKey}-${t.taskNumber} ${t.title} (due ${new Date(t.dueDate).toLocaleDateString()})`);

    return {
      yesterday: yesterdayLines.join('\n'),
      today: todayLines.join('\n'),
      blockers: blockerLines.join('\n'),
    };
  }
}
