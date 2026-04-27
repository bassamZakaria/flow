import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { ReviewRoundStatus } from '@/common/enums/domain.enums';
import { TaskLifecycleStep } from './task-lifecycle-step.entity';
import { User } from '../user/user.entity';

@Entity('review_round')
export class ReviewRound extends BaseUuidEntity {
  @ManyToOne(() => TaskLifecycleStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_lifecycle_step_id' })
  lifecycleStep!: TaskLifecycleStep;

  @Index()
  @Column({ name: 'task_lifecycle_step_id', type: 'int' })
  taskLifecycleStepId!: number;

  @Column({ type: 'int' })
  roundNumber!: number;

  @Column({ type: 'varchar', length: 24, default: ReviewRoundStatus.Pending })
  status!: ReviewRoundStatus;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer?: User | null;

  @Column({ name: 'reviewer_id', type: 'int', nullable: true })
  reviewerId?: number | null;

  @Column({ type: 'timestamp', nullable: true })
  startedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  feedback?: string | null;
}
