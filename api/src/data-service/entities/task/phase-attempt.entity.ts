import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { LifecycleStepKey, PhaseType } from '@/common/enums/domain.enums';
import { Task } from './task.entity';

/**
 * One row per (task, phaseType, attemptNumber). Records each "attempt"
 * a task has made at a given phase, including time spent and (for
 * Development phase recycles) the demo step that triggered the bounce.
 */
@Entity('phase_attempt')
@Unique(['taskId', 'phaseType', 'attemptNumber'])
export class PhaseAttempt extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ type: 'varchar', length: 16 })
  phaseType!: PhaseType;

  @Column({ type: 'int', default: 1 })
  attemptNumber!: number;

  @Column({ type: 'timestamp' })
  startedAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'int', default: 0 })
  totalTimeMinutes!: number;

  // For Development phase recycles only: the step that triggered the bounce
  // (currently always DEMO if set).
  @Column({ type: 'varchar', length: 40, nullable: true })
  bouncedFromStep?: LifecycleStepKey | null;

  // Optional rejection reason captured at bounce time.
  @Column({ type: 'text', nullable: true })
  bouncedReason?: string | null;
}
