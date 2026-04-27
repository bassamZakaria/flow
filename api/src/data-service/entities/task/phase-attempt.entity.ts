import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';

/**
 * One row per bounce attempt. Records each time a BounceCheckpoint step
 * sends the task back, including which step triggered the bounce.
 */
@Entity('phase_attempt')
export class PhaseAttempt extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ type: 'int', default: 1 })
  attemptNumber!: number;

  @Column({ type: 'timestamp' })
  startedAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'int', default: 0 })
  totalTimeMinutes!: number;

  @Column({ name: 'bounced_from_step_id', type: 'int', nullable: true })
  bouncedFromStepId?: number | null;

  @Column({ type: 'text', nullable: true })
  bouncedReason?: string | null;
}
