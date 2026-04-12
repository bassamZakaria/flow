import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { ReviewRoundStatus } from '@/common/enums/domain.enums';
import { TaskPhase } from './task-phase.entity';
import { User } from '../user/user.entity';

@Entity('review_round')
export class ReviewRound extends BaseUuidEntity {
  @ManyToOne(() => TaskPhase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_phase_id' })
  taskPhase!: TaskPhase;

  @Index()
  @Column({ name: 'task_phase_id', type: 'int' })
  taskPhaseId!: number;

  @Column({ type: 'int' })
  roundNumber!: number;

  @Column({ type: 'varchar', length: 24, default: ReviewRoundStatus.Pending })
  status!: ReviewRoundStatus;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewer_id' })
  reviewer?: User | null;

  @Column({ name: 'reviewer_id', type: 'int', nullable: true })
  reviewerId?: number | null;

  @Column({ type: 'datetime', nullable: true })
  startedAt?: Date | null;

  @Column({ type: 'datetime', nullable: true })
  completedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  feedback?: string | null;
}
