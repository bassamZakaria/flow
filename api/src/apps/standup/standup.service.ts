import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, Repository } from 'typeorm';
import { StandupReport } from '@/data-service/entities/activity/standup-report.entity';
import { Squad } from '@/data-service/entities/squad/squad.entity';
import { SquadMember } from '@/data-service/entities/squad/squad-member.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskStatusLog } from '@/data-service/entities/task/task-status-log.entity';
import { TimeEntry } from '@/data-service/entities/time-tracking/time-entry.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkflowStep } from '@/data-service/entities/workflow/workflow-step.entity';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { SquadRole } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

export interface MemberStandupData {
  user: { uuid: string; firstName: string; lastName: string; email: string };
  totalMinutes: number;
  entries: Array<{ taskTitle: string; taskNumber: number; projectKey: string; durationMinutes: number; description: string | null }>;
  activeTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; status: string; priority: string; dueDate: string | null; estimatedMinutes: number; assigneeId: number | null }>;
  overdueTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  todayTasks: Array<{ uuid: string; title: string; taskNumber: number; projectKey: string; dueDate: string }>;
  missingDataTasks: Array<{ uuid: string; title: string; missing: string[] }>;
  suggestions: AutoNarrative;
}

export interface AutoNarrative {
  yesterday: string;
  today: string;
  blockers: string;
}

export interface StandupSquadSummary {
  uuid: string;
  name: string;
  color: string;
  lead: { uuid: string; firstName: string; lastName: string } | null;
  memberUuids: string[];
}

export interface StandupMemberSummary {
  userUuid: string;
  firstName: string;
  lastName: string;
  totalMinutes: number;
  squadName: string | null;
  isLead: boolean;
}

export interface StandupThresholdBuckets {
  thresholdMinutes: number;
  underThreshold: StandupMemberSummary[];
  zeroLogs: StandupMemberSummary[];
  met: StandupMemberSummary[];
}

export interface StandupConsolidatedAsk {
  kind: 'log-time' | 'reconcile-clickup' | 'dedupe-parents' | 'estimate-schedule';
  userUuid: string | null;
  userName: string | null;
  message: string;
  taskUuids: string[];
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
  squads: StandupSquadSummary[];
  thresholdBuckets: StandupThresholdBuckets;
  topHours: StandupMemberSummary[];
  consolidatedAsks: StandupConsolidatedAsk[];
}

export interface StandupHistoryBatchItem {
  uuid: string;
  reportDate: string;
  totalMembers: number;
  totalMinutesLogged: number;
  totalTasksCompleted: number;
  totalOverdue: number;
  perMember: Array<{
    userUuid: string;
    firstName: string;
    lastName: string;
    totalMinutes: number;
    overdueCount: number;
    completedCount: number;
  }>;
}

@Injectable()
export class StandupService {
  constructor(
    @InjectRepository(StandupReport) private readonly reportRepo: Repository<StandupReport>,
    @InjectRepository(Squad) private readonly squadRepo: Repository<Squad>,
    @InjectRepository(SquadMember) private readonly squadMemberRepo: Repository<SquadMember>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskStatusLog) private readonly statusLogRepo: Repository<TaskStatusLog>,
    @InjectRepository(TimeEntry) private readonly entryRepo: Repository<TimeEntry>,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(WorkspaceMember) private readonly memberRepo: Repository<WorkspaceMember>,
    @InjectRepository(Workspace) private readonly workspaceRepo: Repository<Workspace>,
    @InjectRepository(WorkflowStep) private readonly workflowStepRepo: Repository<WorkflowStep>,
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
      .andWhere('p.deleted_at IS NULL')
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
      .andWhere('p.deleted_at IS NULL')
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
      .andWhere('p.deleted_at IS NULL')
      .getMany();

    const prevTransitions = await this.statusLogRepo.find({
      where: { changedAt: Between(prevStart, prevEnd) },
      relations: { task: true, actor: true },
    });

    const terminalSteps = await this.workflowStepRepo.find({ where: { behaviorKind: WorkflowStepBehavior.Terminal } });
    const terminalStepIds = new Set(terminalSteps.map((s) => s.id));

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
        terminalStepIds,
        activeTasks,
        todayTasks,
        overdueTasks,
      });

      return {
        user: { uuid: user.uuid, firstName: user.firstName, lastName: user.lastName, email: user.email },
        totalMinutes,
        entries,
        activeTasks,
        overdueTasks,
        todayTasks,
        missingDataTasks,
        suggestions,
      };
    });

    const totalMinutes = memberData.reduce((s, m) => s + m.totalMinutes, 0);
    const totalOverdue = memberData.reduce((s, m) => s + m.overdueTasks.length, 0);
    const completedToday = allTasks.filter((t) => t.overallStatus === 'DONE').length;

    const squadRows = await this.squadRepo.find({ where: { workspaceId: workspace!.id } });
    const squadMemberRows = squadRows.length
      ? await this.squadMemberRepo.find({
          where: { squadId: In(squadRows.map((s) => s.id)) },
          relations: { user: true },
        })
      : [];
    const squadIdToLeadUser = new Map<number, User>();
    const userIdToSquad = new Map<number, Squad>();
    const userIdIsLead = new Map<number, boolean>();
    const squadIdToMemberUuids = new Map<number, string[]>();
    for (const sm of squadMemberRows) {
      if (!userIdToSquad.has(sm.userId)) {
        const sq = squadRows.find((s) => s.id === sm.squadId);
        if (sq) userIdToSquad.set(sm.userId, sq);
      }
      if (sm.role === SquadRole.Lead) {
        squadIdToLeadUser.set(sm.squadId, sm.user);
        userIdIsLead.set(sm.userId, true);
      }
      const list = squadIdToMemberUuids.get(sm.squadId) ?? [];
      list.push(sm.user.uuid);
      squadIdToMemberUuids.set(sm.squadId, list);
    }

    const squads: StandupSquadSummary[] = squadRows.map((s) => {
      const lead = squadIdToLeadUser.get(s.id);
      return {
        uuid: s.uuid,
        name: s.name,
        color: s.color,
        lead: lead
          ? { uuid: lead.uuid, firstName: lead.firstName, lastName: lead.lastName }
          : null,
        memberUuids: squadIdToMemberUuids.get(s.id) ?? [],
      };
    });

    const memberIdByUuid = new Map<string, number>(members.map((m) => [m.user.uuid, m.userId]));
    const toSummary = (m: MemberStandupData): StandupMemberSummary => {
      const userId = memberIdByUuid.get(m.user.uuid);
      const squad = userId ? userIdToSquad.get(userId) : undefined;
      return {
        userUuid: m.user.uuid,
        firstName: m.user.firstName,
        lastName: m.user.lastName,
        totalMinutes: m.totalMinutes,
        squadName: squad?.name ?? null,
        isLead: userId ? userIdIsLead.get(userId) === true : false,
      };
    };

    const thresholdMinutes = 7 * 60;
    const thresholdBuckets: StandupThresholdBuckets = {
      thresholdMinutes,
      underThreshold: memberData
        .filter((m) => m.totalMinutes > 0 && m.totalMinutes < thresholdMinutes)
        .sort((a, b) => a.totalMinutes - b.totalMinutes)
        .map(toSummary),
      zeroLogs: memberData
        .filter((m) => m.totalMinutes === 0)
        .map(toSummary),
      met: memberData
        .filter((m) => m.totalMinutes >= thresholdMinutes)
        .sort((a, b) => b.totalMinutes - a.totalMinutes)
        .map(toSummary),
    };

    const topHours = [...memberData]
      .sort((a, b) => b.totalMinutes - a.totalMinutes)
      .slice(0, 3)
      .filter((m) => m.totalMinutes > 0)
      .map(toSummary);

    const consolidatedAsks = this.buildConsolidatedAsks(memberData, thresholdMinutes);

    return {
      reportDate: date,
      dayName,
      fullDate,
      members: memberData.sort((a, b) => b.totalMinutes - a.totalMinutes),
      totalMinutes,
      totalMembers: members.length,
      totalOverdue,
      totalTasksCompleted: completedToday,
      squads,
      thresholdBuckets,
      topHours,
      consolidatedAsks,
    };
  }

  private buildConsolidatedAsks(
    memberData: MemberStandupData[],
    thresholdMinutes: number,
  ): StandupConsolidatedAsk[] {
    const asks: StandupConsolidatedAsk[] = [];

    for (const m of memberData) {
      const name = `${m.user.firstName} ${m.user.lastName}`.trim();
      if (m.totalMinutes === 0) {
        asks.push({
          kind: 'reconcile-clickup',
          userUuid: m.user.uuid,
          userName: name,
          message: `${name} has no time entries — verify ClickUp mapping and active assignments.`,
          taskUuids: [],
        });
      } else if (m.totalMinutes < thresholdMinutes) {
        const missing = thresholdMinutes - m.totalMinutes;
        const hrs = Math.floor(missing / 60);
        const mins = missing % 60;
        const missingLabel = hrs ? `${hrs}h${mins ? ` ${mins}m` : ''}` : `${mins}m`;
        asks.push({
          kind: 'log-time',
          userUuid: m.user.uuid,
          userName: name,
          message: `${name} logged under threshold — please log missing ~${missingLabel} by EOD.`,
          taskUuids: [],
        });
      }

      const normalized = new Map<string, typeof m.activeTasks>();
      for (const t of m.activeTasks) {
        const key = t.title.trim().toLowerCase();
        const list = normalized.get(key) ?? [];
        list.push(t);
        normalized.set(key, list);
      }
      for (const [, list] of normalized) {
        if (list.length > 1) {
          asks.push({
            kind: 'dedupe-parents',
            userUuid: m.user.uuid,
            userName: name,
            message: `${name} has ${list.length} active tasks with duplicate titles: "${list[0].title}". Verify these aren't duplicate parents (Gantt will double-count).`,
            taskUuids: list.map((t) => t.uuid),
          });
        }
      }

      const needsBoth = m.missingDataTasks.filter(
        (t) => t.missing.includes('no estimate') && t.missing.includes('no due date'),
      );
      if (needsBoth.length > 0) {
        asks.push({
          kind: 'estimate-schedule',
          userUuid: m.user.uuid,
          userName: name,
          message: `${name} has ${needsBoth.length} task(s) missing both estimate and due date — please partner with your lead to land both.`,
          taskUuids: needsBoth.map((t) => t.uuid),
        });
      }
    }

    return asks;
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

  async getHistoryBatch(
    workspaceUuid: string,
    days = 14,
  ): Promise<StandupHistoryBatchItem[]> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);

    const reports = await this.reportRepo.find({
      where: { workspaceId: workspace!.id },
      order: { reportDate: 'DESC' },
      take: Math.min(Math.max(days, 1), 60),
    });

    return reports.map((r) => {
      let parsed: StandupData | null = null;
      try {
        parsed = JSON.parse(r.content) as StandupData;
      } catch {
        parsed = null;
      }

      const perMember = (parsed?.members ?? []).map((m) => ({
        userUuid: m.user.uuid,
        firstName: m.user.firstName,
        lastName: m.user.lastName,
        totalMinutes: m.totalMinutes,
        overdueCount: m.overdueTasks?.length ?? 0,
        completedCount: (m.entries ?? []).length,
      }));

      return {
        uuid: r.uuid,
        reportDate: r.reportDate,
        totalMembers: r.totalMembers,
        totalMinutesLogged: r.totalMinutesLogged,
        totalTasksCompleted: r.totalTasksCompleted,
        totalOverdue: r.totalOverdue,
        perMember,
      };
    });
  }

  async getReport(workspaceUuid: string, uuid: string): Promise<StandupReport & { parsed: StandupData }> {
    const workspace = await this.workspaceRepo.findOne({ where: { uuid: workspaceUuid } });
    if (!workspace) ExceptionUtility.notFound('Workspace', workspaceUuid);
    // Scope the lookup to the caller's workspace (the :workspaceUuid route is
    // membership-checked by the guard) so a foreign report uuid can't be read.
    const report = await this.reportRepo.findOne({ where: { uuid, workspaceId: workspace!.id } });
    if (!report) ExceptionUtility.notFound('StandupReport', uuid);
    return Object.assign(report!, { parsed: JSON.parse(report!.content) });
  }

  private buildSuggestions(ctx: {
    userId: number;
    prevEntries: TimeEntry[];
    prevTransitions: TaskStatusLog[];
    terminalStepIds: Set<number>;
    activeTasks: MemberStandupData['activeTasks'];
    todayTasks: MemberStandupData['todayTasks'];
    overdueTasks: MemberStandupData['overdueTasks'];
  }): AutoNarrative {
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
      .filter((t) => t.toWorkflowStepId != null && ctx.terminalStepIds.has(t.toWorkflowStepId))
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
