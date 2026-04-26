import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { AnyPhaseStatus } from '@/common/enums/domain.enums';
import { TaskPhase } from './task-phase.entity';
import { User } from '../user/user.entity';

@Entity('phase_step')
@Unique(['taskPhaseId', 'stepKey'])
export class PhaseStep extends BaseUuidEntity {
  @ManyToOne(() => TaskPhase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_phase_id' })
  taskPhase!: TaskPhase;

  @Index()
  @Column({ name: 'task_phase_id', type: 'int' })
  taskPhaseId!: number;

  /** Which in-phase status this step corresponds to (e.g. DESIGN, DESIGN_REVIEW). */
  @Column({ type: 'varchar', length: 40 })
  stepKey!: AnyPhaseStatus;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee?: User | null;

  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  assigneeId?: number | null;

  @Column({ type: 'int', nullable: true })
  estimatedMinutes?: number | null;

  @Column({ type: 'int', nullable: true })
  actualMinutes?: number | null;

  @Column({ type: 'int', default: 0 })
  position!: number;

  // ------ Scheduling (post-MVP) ------
  @Column({ type: 'timestamp', nullable: true })
  plannedStart?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  plannedFinish?: Date | null;

  @Column({ type: 'boolean', default: false })
  isCritical!: boolean;
}
