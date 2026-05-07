import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { User } from '../user/user.entity';
import { Workspace } from '../workspace/workspace.entity';
import { DailyPlanItem } from './daily-plan-item.entity';

@Entity('daily_plan')
@Index(['userId', 'planDate'], { unique: true })
@Index(['workspaceId', 'planDate'])
export class DailyPlan extends BaseUuidEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  // ISO date in user_tz, e.g. "2026-05-06". Computed at seed/commit, never recomputed.
  @Column({ name: 'plan_date', type: 'date' })
  planDate!: string;

  @Column({ name: 'user_tz', type: 'varchar', length: 64 })
  userTz!: string;

  @Column({ name: 'committed_at', type: 'timestamp', nullable: true })
  committedAt?: Date | null;

  @Column({ name: 'total_planned_minutes', type: 'int', default: 0 })
  totalPlannedMinutes!: number;

  // Snapshot of total_planned_minutes at the moment "Start the day" fires.
  // NULL before commit. Append-only — never updated after commit. Lets the
  // Focus fit strip show "delta from commit" without relying on revisions.
  @Column({ name: 'committed_total_planned_minutes', type: 'int', nullable: true })
  committedTotalPlannedMinutes?: number | null;

  @Column({ name: 'actual_minutes', type: 'int', nullable: true })
  actualMinutes?: number | null;

  @Column({ name: 'eta_accuracy_pct', type: 'decimal', precision: 4, scale: 3, nullable: true })
  etaAccuracyPct?: string | null;

  @Column({ name: 'rollup_algo_version', type: 'int', default: 1 })
  rollupAlgoVersion!: number;

  @OneToMany(() => DailyPlanItem, (item) => item.plan)
  items?: DailyPlanItem[];
}
