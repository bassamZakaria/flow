import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Workspace } from '../workspace/workspace.entity';

@Entity('workspace_clickup_integration')
export class WorkspaceClickupIntegration extends BaseUuidEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index({ unique: true })
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @Column({ type: 'varchar', length: 255 })
  apiToken!: string;

  @Column({ type: 'varchar', length: 64 })
  clickupTeamId!: string;

  @Column({ type: 'varchar', length: 255 })
  clickupTeamName!: string;

  @Column({ type: 'timestamp', nullable: true })
  lastSyncAt?: Date | null;

  @Column({ type: 'boolean', default: false })
  authError!: boolean;
}
