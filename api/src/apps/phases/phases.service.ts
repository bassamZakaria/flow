import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TaskPhase } from '@/data-service/entities/task/task-phase.entity';
import { PhaseStep } from '@/data-service/entities/task/phase-step.entity';
import { ReviewRound } from '@/data-service/entities/task/review-round.entity';
import { Task } from '@/data-service/entities/task/task.entity';
import {
  AnyPhaseStatus,
  DesignStatus,
  DevStatus,
  ReviewRoundStatus,
} from '@/common/enums/domain.enums';
import { deriveStepState } from '@/common/enums/phase-transitions';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { UsersService } from '../users/users.service';
import { TaskLifecycleService } from '../tasks/task-lifecycle.service';
import {
  TransitionPhaseDto,
  UpdatePhaseStepDto,
  UpdateReviewRoundDto,
} from './dtos/phase.dto';

@Injectable()
export class PhasesService {
  constructor(
    @InjectRepository(TaskPhase) private readonly phaseRepo: Repository<TaskPhase>,
    @InjectRepository(PhaseStep) private readonly stepRepo: Repository<PhaseStep>,
    @InjectRepository(ReviewRound) private readonly roundRepo: Repository<ReviewRound>,
    @InjectRepository(Task) private readonly taskRepo: Repository<Task>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
    private readonly lifecycle: TaskLifecycleService,
  ) {}

  /** List phases for a task with their steps and derived visual states. */
  async listForTask(taskUuid: string): Promise<Array<Record<string, unknown>>> {
    const task = await this.taskRepo.findOne({ where: { uuid: taskUuid } });
    if (!task) ExceptionUtility.notFound('Task', taskUuid);

    const phases = await this.phaseRepo.find({
      where: { taskId: task!.id },
      order: { phaseType: 'ASC' },
    });

    return Promise.all(
      phases.map(async (phase) => {
        const [steps, rounds] = await Promise.all([
          this.stepRepo.find({
            where: { taskPhaseId: phase.id },
            relations: { assignee: true },
            order: { position: 'ASC' },
          }),
          this.roundRepo.find({
            where: { taskPhaseId: phase.id },
            relations: { reviewer: true },
            order: { roundNumber: 'ASC' },
          }),
        ]);
        return {
          ...phase,
          steps: steps.map((s) => ({
            ...s,
            state: deriveStepState(phase.phaseType, phase.status, s.stepKey),
          })),
          reviewRounds: rounds,
        };
      }),
    );
  }

  async findByUuid(uuid: string): Promise<TaskPhase> {
    const phase = await this.phaseRepo.findOne({ where: { uuid } });
    if (!phase) ExceptionUtility.notFound('TaskPhase', uuid);
    return phase!;
  }

  async transition(uuid: string, dto: TransitionPhaseDto): Promise<TaskPhase> {
    const phase = await this.findByUuid(uuid);
    const reviewer = dto.reviewerUuid ? await this.usersService.findByUuid(dto.reviewerUuid) : null;

    return this.dataSource.transaction(async (manager) => {
      return this.lifecycle.transitionPhase(manager, phase, dto.toStatus as AnyPhaseStatus, {
        feedback: dto.comment,
        reviewerId: reviewer?.id ?? null,
      });
    });
  }

  async updateStep(uuid: string, dto: UpdatePhaseStepDto): Promise<PhaseStep> {
    const step = await this.stepRepo.findOne({ where: { uuid } });
    if (!step) ExceptionUtility.notFound('PhaseStep', uuid);

    if (dto.assigneeUuid !== undefined) {
      if (dto.assigneeUuid === null) {
        step!.assigneeId = null;
      } else {
        const user = await this.usersService.findByUuid(dto.assigneeUuid);
        step!.assigneeId = user.id;
      }
    }
    if (dto.estimatedMinutes !== undefined) {
      step!.estimatedMinutes = dto.estimatedMinutes;
    }
    const saved = await this.stepRepo.save(step!);

    // Roll up estimated_total_minutes to phase + task
    await this.rollupEstimates(step!.taskPhaseId);
    return saved;
  }

  private async rollupEstimates(taskPhaseId: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const sum = await manager
        .createQueryBuilder(PhaseStep, 's')
        .select('COALESCE(SUM(s.estimated_minutes), 0)', 'total')
        .where('s.task_phase_id = :id', { id: taskPhaseId })
        .getRawOne<{ total: number }>();
      const phaseTotal = Number(sum?.total ?? 0);
      await manager.update(TaskPhase, { id: taskPhaseId }, { estimatedTotalMinutes: phaseTotal });

      const phase = await manager.findOne(TaskPhase, { where: { id: taskPhaseId } });
      if (!phase) return;
      const allPhases = await manager.find(TaskPhase, { where: { taskId: phase.taskId } });
      const taskTotal = allPhases.reduce((acc, p) => acc + (p.estimatedTotalMinutes ?? 0), 0);
      await manager.update(Task, { id: phase.taskId }, { estimatedTotalMinutes: taskTotal });
    });
  }

  async listReviewRounds(phaseUuid: string): Promise<ReviewRound[]> {
    const phase = await this.findByUuid(phaseUuid);
    return this.roundRepo.find({
      where: { taskPhaseId: phase.id },
      relations: { reviewer: true },
      order: { roundNumber: 'ASC' },
    });
  }

  async updateReviewRound(uuid: string, dto: UpdateReviewRoundDto): Promise<ReviewRound> {
    const round = await this.roundRepo.findOne({ where: { uuid } });
    if (!round) ExceptionUtility.notFound('ReviewRound', uuid);

    const reviewer = dto.reviewerUuid ? await this.usersService.findByUuid(dto.reviewerUuid) : null;
    if (reviewer) round!.reviewerId = reviewer.id;
    if (dto.feedback !== undefined) round!.feedback = dto.feedback;

    return this.dataSource.transaction(async (manager) => {
      round!.status = dto.status;
      if (
        dto.status === ReviewRoundStatus.Approved ||
        dto.status === ReviewRoundStatus.ChangesRequested
      ) {
        round!.completedAt = new Date();
      }
      const saved = await manager.save(ReviewRound, round!);

      // Phase advancement based on round outcome
      const phase = await manager.findOne(TaskPhase, { where: { id: round!.taskPhaseId } });
      if (!phase) return saved;

      if (dto.status === ReviewRoundStatus.Approved) {
        const terminal =
          phase.phaseType === 'DESIGN' ? DesignStatus.Completed : DevStatus.Completed;
        await this.lifecycle.transitionPhase(manager, phase, terminal as AnyPhaseStatus);
      } else if (dto.status === ReviewRoundStatus.ChangesRequested) {
        const fixStatus =
          phase.phaseType === 'DESIGN'
            ? DesignStatus.PendingDesignCommentFixes
            : DevStatus.PendingPrCommentFixes;
        await this.lifecycle.transitionPhase(manager, phase, fixStatus as AnyPhaseStatus, {
          feedback: dto.feedback,
        });
      }
      return saved;
    });
  }
}
