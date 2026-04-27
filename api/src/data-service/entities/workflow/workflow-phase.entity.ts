import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowVersion } from './workflow-version.entity';

@Entity('workflow_phase')
export class WorkflowPhase extends BaseUuidEntity {
  @ManyToOne(() => WorkflowVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_version_id' })
  workflowVersion!: WorkflowVersion;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int' })
  workflowVersionId!: number;

  @Column({ type: 'varchar', length: 80 })
  name!: string;

  @Column({ type: 'varchar', length: 16, default: '#6366F1' })
  color!: string;

  @Column({ type: 'int', default: 0 })
  position!: number;
}
