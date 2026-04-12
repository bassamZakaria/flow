import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Task } from '@/data-service/entities/task/task.entity';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { TaskDependency } from '@/data-service/entities/task/task-dependency.entity';
import { UserCapacity } from '@/data-service/entities/user/user-capacity.entity';
import { Project } from '@/data-service/entities/project/project.entity';
import { DependencyType, PhaseType, TaskType } from '@/common/enums/domain.enums';
import { stepKeysForPhase } from '@/common/enums/phase-transitions';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ProjectsService } from '../projects/projects.service';

/**
 * Auto-planner — implements the algorithm from ARCHITECTURE.md §16.
 *
 * Per-phase_step scheduling:
 *   1. Build DAG of phase_steps for every non-epic task in the project.
 *      - Intra-task edges: step[i] → step[i+1] within the same phase.
 *      - Inter-task edges: for each FINISH_TO_START task dependency,
 *        last-step(predecessor) → first-step(successor, same phase type).
 *   2. Topological sort. Cycles → validation error.
 *   3. Forward pass: earliest_start = max(
 *        max(earliest_finish of predecessors) + lag,
 *        assignee_next_available
 *      ), earliest_finish via hours_per_day capacity.
 *   4. Backward pass: latest_start / latest_finish from project end.
 *   5. Critical path: slack = 0.
 *   6. Persist plannedStart / plannedFinish / isCritical on phase_step.
 *
 * Capacity shaping: distributes step.estimatedMinutes across the assignee's
 * working hours_per_day, skipping daysOff ranges.
 */
@Injectable()
export class SchedulingService {
  private readonly logger = new Logger(SchedulingService.name);

  constructor(
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectRepository(TaskPhase) private readonly phaseRepo: Repository<TaskPhase>,
    @InjectRepository(PhaseStep) private readonly stepRepo: Repository<PhaseStep>,
    @InjectRepository(TaskDependency) private readonly depRepo: Repository<TaskDependency>,
    @InjectRepository(UserCapacity) private readonly capacityRepo: Repository<UserCapacity>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly projectsService: ProjectsService,
  ) {}

  async runForProject(projectUuid: string, opts: { startDate?: Date } = {}): Promise<{
    scheduled: number;
    criticalPath: string[]; // step UUIDs
    violations: Array<{ stepUuid: string; message: string }>;
    projectFinish: Date | null;
  }> {
    const project = await this.projectsService.findByUuid(projectUuid);
    const startDate = opts.startDate ?? startOfDay(new Date());

    // Load all non-epic tasks + their phases and steps
    const tasks = await this.taskRepo.find({
      where: { projectId: project.id },
    });
    const eligibleTasks = tasks.filter((t) => t.type !== TaskType.Epic);
    if (eligibleTasks.length === 0) {
      return { scheduled: 0, criticalPath: [], violations: [], projectFinish: null };
    }
    const taskIds = eligibleTasks.map((t) => t.id);

    const phases = await this.phaseRepo.find({ where: { taskId: In(taskIds) } });
    const phaseIds = phases.map((p) => p.id);
    const steps = await this.stepRepo.find({
      where: { taskPhaseId: In(phaseIds) },
      order: { position: 'ASC' },
    });
    const dependencies = await this.depRepo.find({
      where: [{ predecessorTaskId: In(taskIds) }, { successorTaskId: In(taskIds) }],
    });
    const capacities = await this.capacityRepo.find({ where: { workspaceId: project.workspaceId } });

    // ------ Build DAG ------
    const stepById = new Map<number, PhaseStep>();
    for (const s of steps) stepById.set(s.id, s);
    const phaseById = new Map<number, TaskPhase>();
    for (const p of phases) phaseById.set(p.id, p);

    // Only schedule "work" steps — skip PENDING_* rows which are handoffs with zero work.
    const workSteps = steps.filter((s) => !String(s.stepKey).startsWith('PENDING_'));

    // Group steps by (taskId, phaseType) → ordered list
    const stepsByTaskPhase = new Map<string, PhaseStep[]>();
    for (const s of workSteps) {
      const phase = phaseById.get(s.taskPhaseId)!;
      const key = `${phase.taskId}:${phase.phaseType}`;
      const list = stepsByTaskPhase.get(key) ?? [];
      list.push(s);
      stepsByTaskPhase.set(key, list);
    }
    for (const list of stepsByTaskPhase.values()) list.sort((a, b) => a.position - b.position);

    // Adjacency map (successor → predecessors)
    const predecessors = new Map<number, number[]>();
    const successors = new Map<number, number[]>();
    const addEdge = (from: number, to: number) => {
      const s = successors.get(from) ?? [];
      s.push(to);
      successors.set(from, s);
      const p = predecessors.get(to) ?? [];
      p.push(from);
      predecessors.set(to, p);
    };

    // Intra-phase edges
    for (const list of stepsByTaskPhase.values()) {
      for (let i = 0; i < list.length - 1; i++) {
        addEdge(list[i].id, list[i + 1].id);
      }
    }

    // Inter-task edges from task_dependency (FINISH_TO_START only for MVP)
    for (const dep of dependencies) {
      if (dep.dependencyType !== DependencyType.FinishToStart) continue;
      // Find last step of predecessor (prefer DEV if present, else DESIGN), first step of successor
      const predDev = stepsByTaskPhase.get(`${dep.predecessorTaskId}:${PhaseType.Development}`);
      const predDesign = stepsByTaskPhase.get(`${dep.predecessorTaskId}:${PhaseType.Design}`);
      const succDesign = stepsByTaskPhase.get(`${dep.successorTaskId}:${PhaseType.Design}`);
      const succDev = stepsByTaskPhase.get(`${dep.successorTaskId}:${PhaseType.Development}`);

      const predLast = (predDev ?? predDesign)?.slice(-1)[0];
      const succFirst = (succDesign ?? succDev)?.[0];
      if (predLast && succFirst) addEdge(predLast.id, succFirst.id);
    }

    // ------ Topological sort (Kahn's algorithm) ------
    const inDegree = new Map<number, number>();
    for (const s of workSteps) inDegree.set(s.id, 0);
    for (const [, preds] of predecessors) {
      for (const _ of preds) {
        /* no-op just to iterate */
      }
    }
    for (const [to, preds] of predecessors) {
      inDegree.set(to, preds.length);
    }
    const queue: number[] = [];
    for (const [id, deg] of inDegree) if (deg === 0) queue.push(id);
    const topo: number[] = [];
    while (queue.length) {
      const id = queue.shift()!;
      topo.push(id);
      for (const succ of successors.get(id) ?? []) {
        const next = (inDegree.get(succ) ?? 0) - 1;
        inDegree.set(succ, next);
        if (next === 0) queue.push(succ);
      }
    }
    if (topo.length !== workSteps.length) {
      ExceptionUtility.unprocessable('Scheduling graph contains a cycle — break dependency cycles before running');
    }

    // ------ Forward pass ------
    const earliestStart = new Map<number, Date>();
    const earliestFinish = new Map<number, Date>();
    const assigneeNextAvailable = new Map<number, Date>(); // keyed by userId

    // Helper: default capacity for an unknown user
    const defaultHoursPerDay = 8;
    const capacityByUser = new Map<number, UserCapacity>();
    for (const c of capacities) capacityByUser.set(c.userId, c);

    for (const stepId of topo) {
      const step = stepById.get(stepId)!;
      const estMinutes = step.estimatedMinutes ?? 60; // default: 1h if unset

      // Earliest start: after all predecessors finish
      let earliest = startDate;
      for (const predId of predecessors.get(stepId) ?? []) {
        const predFinish = earliestFinish.get(predId);
        if (predFinish && predFinish > earliest) earliest = predFinish;
      }
      // ...and after assignee becomes available
      if (step.assigneeId != null) {
        const avail = assigneeNextAvailable.get(step.assigneeId);
        if (avail && avail > earliest) earliest = avail;
      }

      // Distribute estMinutes across workdays at assignee's capacity
      const cap = step.assigneeId != null ? capacityByUser.get(step.assigneeId) : undefined;
      const hoursPerDay = cap?.hoursPerDay ?? defaultHoursPerDay;
      const daysOff = parseDaysOff(cap?.daysOff ?? null);

      const finish = addWorkMinutes(earliest, estMinutes, hoursPerDay, daysOff);

      earliestStart.set(stepId, earliest);
      earliestFinish.set(stepId, finish);
      if (step.assigneeId != null) assigneeNextAvailable.set(step.assigneeId, finish);
    }

    // Determine project finish
    let projectFinish: Date | null = null;
    for (const finish of earliestFinish.values()) {
      if (!projectFinish || finish > projectFinish) projectFinish = finish;
    }

    // ------ Backward pass ------
    const latestStart = new Map<number, Date>();
    const latestFinish = new Map<number, Date>();
    for (const stepId of [...topo].reverse()) {
      const succs = successors.get(stepId) ?? [];
      let lf: Date;
      if (succs.length === 0) {
        lf = projectFinish ?? new Date(earliestFinish.get(stepId)!);
      } else {
        lf = succs.reduce<Date>((acc, sid) => {
          const ls = latestStart.get(sid)!;
          return ls < acc ? ls : acc;
        }, new Date(8640000000000000));
      }
      const step = stepById.get(stepId)!;
      const estMinutes = step.estimatedMinutes ?? 60;
      const ls = subtractWorkMinutes(lf, estMinutes);
      latestFinish.set(stepId, lf);
      latestStart.set(stepId, ls);
    }

    // ------ Critical path (slack = 0) ------
    const criticalIds = new Set<number>();
    for (const stepId of workSteps.map((s) => s.id)) {
      const es = earliestStart.get(stepId);
      const ls = latestStart.get(stepId);
      if (es && ls && Math.abs(ls.getTime() - es.getTime()) < 60_000) {
        criticalIds.add(stepId);
      }
    }

    // ------ Persist ------
    await this.dataSource.transaction(async (manager) => {
      for (const step of workSteps) {
        await manager.update(
          PhaseStep,
          { id: step.id },
          {
            plannedStart: earliestStart.get(step.id) ?? null,
            plannedFinish: earliestFinish.get(step.id) ?? null,
            isCritical: criticalIds.has(step.id),
          },
        );
      }
    });

    const criticalPath = [...criticalIds]
      .map((id) => stepById.get(id)?.uuid)
      .filter((u): u is string => !!u);

    this.logger.log(
      `Scheduled ${workSteps.length} steps for project ${project.key} — critical ${criticalPath.length} — finish ${projectFinish?.toISOString() ?? 'n/a'}`,
    );

    return {
      scheduled: workSteps.length,
      criticalPath,
      violations: [],
      projectFinish,
    };
  }

  /** Returns project → tasks → phases → steps with scheduling data, for Gantt rendering. */
  async ganttDataForProject(projectUuid: string): Promise<{
    project: Pick<Project, 'id' | 'uuid' | 'name' | 'key'>;
    steps: Array<{
      stepUuid: string;
      taskUuid: string;
      taskNumber: number;
      taskTitle: string;
      phaseType: PhaseType;
      stepKey: string;
      assigneeId: number | null;
      plannedStart: Date | null;
      plannedFinish: Date | null;
      isCritical: boolean;
      estimatedMinutes: number | null;
    }>;
    dependencies: Array<{ fromTaskUuid: string; toTaskUuid: string }>;
  }> {
    const project = await this.projectsService.findByUuid(projectUuid);

    const tasks = await this.taskRepo.find({ where: { projectId: project.id } });
    const taskIds = tasks.map((t) => t.id);
    const taskByIdMap = new Map(tasks.map((t) => [t.id, t]));

    const phases = await this.phaseRepo.find({ where: { taskId: In(taskIds) } });
    const phaseIds = phases.map((p) => p.id);
    const phaseByIdMap = new Map(phases.map((p) => [p.id, p]));

    const steps = await this.stepRepo.find({
      where: { taskPhaseId: In(phaseIds) },
      order: { position: 'ASC' },
    });

    const deps = await this.depRepo.find({
      where: [{ predecessorTaskId: In(taskIds) }, { successorTaskId: In(taskIds) }],
    });

    return {
      project: { id: project.id, uuid: project.uuid, name: project.name, key: project.key },
      steps: steps.map((s) => {
        const phase = phaseByIdMap.get(s.taskPhaseId)!;
        const task = taskByIdMap.get(phase.taskId)!;
        return {
          stepUuid: s.uuid,
          taskUuid: task.uuid,
          taskNumber: task.taskNumber,
          taskTitle: task.title,
          phaseType: phase.phaseType,
          stepKey: s.stepKey,
          assigneeId: s.assigneeId ?? null,
          plannedStart: s.plannedStart ?? null,
          plannedFinish: s.plannedFinish ?? null,
          isCritical: s.isCritical,
          estimatedMinutes: s.estimatedMinutes ?? null,
        };
      }),
      dependencies: deps.map((d) => ({
        fromTaskUuid: tasks.find((t) => t.id === d.predecessorTaskId)?.uuid ?? '',
        toTaskUuid: tasks.find((t) => t.id === d.successorTaskId)?.uuid ?? '',
      })),
    };
  }
}

// ---------- helpers ----------
function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(9, 0, 0, 0); // workdays start at 9am
  return x;
}

function parseDaysOff(raw: string | null): Array<{ from: Date; to: Date }> {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw) as Array<{ from: string; to: string }>;
    return arr.map((r) => ({ from: new Date(r.from), to: new Date(r.to) }));
  } catch {
    return [];
  }
}

function isInDaysOff(d: Date, offs: Array<{ from: Date; to: Date }>): boolean {
  return offs.some((r) => d >= r.from && d <= r.to);
}

function addWorkMinutes(
  start: Date,
  minutes: number,
  hoursPerDay: number,
  daysOff: Array<{ from: Date; to: Date }>,
): Date {
  let cursor = new Date(start);
  let remaining = minutes;
  const minutesPerDay = hoursPerDay * 60;

  // Skip weekends and days off
  while (isWeekend(cursor) || isInDaysOff(cursor, daysOff)) {
    cursor = nextMorning(cursor);
  }

  while (remaining > 0) {
    const dayEnd = new Date(cursor);
    dayEnd.setHours(9, 0, 0, 0);
    dayEnd.setMinutes(minutesPerDay);
    const minutesAvailableToday = Math.max(0, (dayEnd.getTime() - cursor.getTime()) / 60000);
    const chunk = Math.min(remaining, minutesAvailableToday);
    cursor = new Date(cursor.getTime() + chunk * 60000);
    remaining -= chunk;
    if (remaining > 0) {
      cursor = nextMorning(cursor);
      while (isWeekend(cursor) || isInDaysOff(cursor, daysOff)) {
        cursor = nextMorning(cursor);
      }
    }
  }
  return cursor;
}

function subtractWorkMinutes(finish: Date, minutes: number): Date {
  // Simplified: for backward pass we approximate without capacity shaping.
  return new Date(finish.getTime() - minutes * 60000);
}

function nextMorning(d: Date): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + 1);
  next.setHours(9, 0, 0, 0);
  return next;
}

function isWeekend(d: Date): boolean {
  const day = d.getDay();
  return day === 0 || day === 6;
}
