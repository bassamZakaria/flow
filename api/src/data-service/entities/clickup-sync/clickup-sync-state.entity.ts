import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseEntity } from '../base.entity';
import { Task } from '../task/task.entity';

// Synced-field values as of the last successful sync; basis of conflict detection.
export interface ClickupSyncSnapshot {
  title: string;
  description: string | null;
  overallStatus: string;
  priority: string;
  startDate: string | null; // ISO
  dueDate: string | null; // ISO
  assigneeEmail: string | null;
  estimatedTotalMinutes: number;
}

@Entity('clickup_sync_state')
export class ClickupSyncState extends BaseEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index({ unique: true })
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  clickupTaskId!: string;

  @Index()
  @Column({ type: 'varchar', length: 64 })
  clickupListId!: string;

  @Column({ type: 'timestamp' })
  lastSyncedAt!: Date;

  @Column({ type: 'jsonb' })
  snapshot!: ClickupSyncSnapshot;
}
