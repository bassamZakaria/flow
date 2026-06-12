import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from '../task/task.entity';
import { ClickupSyncRun } from './clickup-sync-run.entity';
import { User } from '../user/user.entity';
import { ClickupConflictResolution } from '@/common/enums/domain.enums';
import type { ClickupSyncSnapshot } from './clickup-sync-state.entity';

export interface ClickupFieldDiff {
  field: keyof ClickupSyncSnapshot;
  flowValue: unknown;
  clickupValue: unknown;
}

@Entity('clickup_sync_conflict')
export class ClickupSyncConflict extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @ManyToOne(() => ClickupSyncRun, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'sync_run_id' })
  syncRun!: ClickupSyncRun;

  @Column({ name: 'sync_run_id', type: 'int' })
  syncRunId!: number;

  @Column({ type: 'jsonb' })
  fieldDiffs!: ClickupFieldDiff[];

  // Full incoming ClickUp snapshot so TAKE_CLICKUP can apply it later.
  @Column({ type: 'jsonb' })
  clickupSnapshot!: ClickupSyncSnapshot;

  @Index()
  @Column({ type: 'varchar', length: 16, default: ClickupConflictResolution.Open })
  resolution!: ClickupConflictResolution;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'resolved_by_id' })
  resolvedBy?: User | null;

  @Column({ name: 'resolved_by_id', type: 'int', nullable: true })
  resolvedById?: number | null;

  @Column({ type: 'timestamp', nullable: true })
  resolvedAt?: Date | null;
}
