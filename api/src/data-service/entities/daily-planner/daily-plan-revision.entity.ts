import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { DailyPlan } from './daily-plan.entity';

export type DailyPlanRevisionKind =
  | 'add'
  | 'remove'
  | 'reorder'
  | 'minutes'
  | 'private'
  | 'status';

@Entity('daily_plan_revision')
@Index(['planId', 'changedAt'])
export class DailyPlanRevision {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => DailyPlan, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plan_id' })
  plan!: DailyPlan;

  @Column({ name: 'plan_id', type: 'int' })
  planId!: number;

  @CreateDateColumn({ name: 'changed_at', type: 'timestamp' })
  changedAt!: Date;

  @Column({ name: 'change_kind', type: 'varchar', length: 32 })
  changeKind!: DailyPlanRevisionKind;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;
}
