import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { WorkflowStatus } from '@/common/enums/workflow.enums';
import { Workspace } from '../workspace/workspace.entity';
import { User } from '../user/user.entity';

@Entity('workflow')
export class Workflow extends BaseDeletableEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 16, default: '#6366F1' })
  color!: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  iconName?: string | null;

  @Column({ type: 'varchar', length: 16, default: WorkflowStatus.Active })
  status!: WorkflowStatus;

  @Column({ name: 'is_system', type: 'boolean', default: false })
  isSystem!: boolean;

  @Column({ name: 'enforce_connections', type: 'boolean', default: false })
  enforceConnections!: boolean;

  @Column({ name: 'auto_migrate_on_publish', type: 'boolean', default: false })
  autoMigrateOnPublish!: boolean;

  @Index()
  @Column({ name: 'current_version_id', type: 'int', nullable: true })
  currentVersionId?: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User | null;

  @Index()
  @Column({ name: 'created_by_id', type: 'int', nullable: true })
  createdById?: number | null;
}
