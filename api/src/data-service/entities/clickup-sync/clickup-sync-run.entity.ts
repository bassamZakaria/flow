import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkspaceClickupIntegration } from './workspace-clickup-integration.entity';
import { ClickupSyncRunStatus } from '@/common/enums/domain.enums';

export interface ClickupSyncRunStats {
  created: number;
  updated: number;
  skipped: number;
  conflicts: number;
  cancelled: number;
  comments: number;
  timeEntries: number;
  usersProvisioned: number;
  unmatchedAssignees: number;
  errors: Array<{ clickupTaskId?: string; message: string }>;
}

@Entity('clickup_sync_run')
export class ClickupSyncRun extends BaseUuidEntity {
  @ManyToOne(() => WorkspaceClickupIntegration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'integration_id' })
  integration!: WorkspaceClickupIntegration;

  @Index()
  @Column({ name: 'integration_id', type: 'int' })
  integrationId!: number;

  @Column({ type: 'varchar', length: 16, default: ClickupSyncRunStatus.Running })
  status!: ClickupSyncRunStatus;

  @Column({ type: 'timestamp' })
  startedAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  finishedAt?: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  stats?: ClickupSyncRunStats | null;

  @Column({ type: 'text', nullable: true })
  error?: string | null;
}
