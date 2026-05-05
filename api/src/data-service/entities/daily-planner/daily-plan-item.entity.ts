import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from '../task/task.entity';
import { DailyPlan } from './daily-plan.entity';

export type DailyPlanItemStatus = 'planned' | 'done' | 'carried' | 'dropped';

@Entity('daily_plan_item')
@Index(['planId', 'position'])
@Index(['planId', 'taskId'], { unique: true })
export class DailyPlanItem extends BaseUuidEntity {
  @ManyToOne(() => DailyPlan, (plan) => plan.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'plan_id' })
  plan!: DailyPlan;

  @Column({ name: 'plan_id', type: 'int' })
  planId!: number;

  @ManyToOne(() => Task, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'task_id' })
  task?: Task | null;

  @Column({ name: 'task_id', type: 'int', nullable: true })
  taskId?: number | null;

  @Column({ type: 'int', default: 0 })
  position!: number;

  // NULL = use task estimate at read time. Set when the user overrides for the day.
  @Column({ name: 'planned_minutes', type: 'int', nullable: true })
  plannedMinutes?: number | null;

  @Column({ type: 'varchar', length: 16, default: 'planned' })
  status!: DailyPlanItemStatus;

  @Column({ name: 'is_private', type: 'boolean', default: false })
  isPrivate!: boolean;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt?: Date | null;

  @Column({ name: 'completed_at', type: 'timestamp', nullable: true })
  completedAt?: Date | null;

  @Column({ name: 'actual_minutes', type: 'int', nullable: true })
  actualMinutes?: number | null;
}
