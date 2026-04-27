import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Workspace } from '../workspace/workspace.entity';
import { User } from '../user/user.entity';

/**
 * Persisted daily standup report. Stores the full generated content
 * so teams can review past standups and track history.
 */
@Entity('standup_report')
export class StandupReport extends BaseUuidEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @Index()
  @Column({ type: 'varchar', length: 10 })
  reportDate!: string; // YYYY-MM-DD

  @Column({ type: 'timestamp' })
  generatedAt!: Date;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'generated_by_id' })
  generatedBy?: User | null;

  @Column({ name: 'generated_by_id', type: 'int', nullable: true })
  generatedById?: number | null;

  // Full report as JSON blob — includes per-member data, metrics, action items
  @Column({ type: 'text' })
  content!: string;

  // Summary stats for quick display without parsing content
  @Column({ type: 'int', default: 0 })
  totalMembers!: number;

  @Column({ type: 'int', default: 0 })
  totalMinutesLogged!: number;

  @Column({ type: 'int', default: 0 })
  totalTasksCompleted!: number;

  @Column({ type: 'int', default: 0 })
  totalOverdue!: number;
}
