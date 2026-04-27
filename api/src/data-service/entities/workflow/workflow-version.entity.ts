import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowVersionStatus } from '@/common/enums/workflow.enums';
import { Workflow } from './workflow.entity';
import { User } from '../user/user.entity';

@Entity('workflow_version')
export class WorkflowVersion extends BaseUuidEntity {
  @ManyToOne(() => Workflow, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_id' })
  workflow!: Workflow;

  @Index()
  @Column({ name: 'workflow_id', type: 'int' })
  workflowId!: number;

  @Column({ name: 'version_number', type: 'int' })
  versionNumber!: number;

  @Column({ type: 'varchar', length: 16, default: WorkflowVersionStatus.Draft })
  status!: WorkflowVersionStatus;

  @Column({ name: 'published_at', type: 'timestamp', nullable: true })
  publishedAt?: Date | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'published_by_id' })
  publishedBy?: User | null;

  @Index()
  @Column({ name: 'published_by_id', type: 'int', nullable: true })
  publishedById?: number | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;
}
