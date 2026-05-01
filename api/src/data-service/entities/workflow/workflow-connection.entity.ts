import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowVersion } from './workflow-version.entity';
import { WorkflowStep } from './workflow-step.entity';

@Entity('workflow_connection')
@Unique(['workflowVersionId', 'fromStepId', 'toStepId'])
export class WorkflowConnection extends BaseUuidEntity {
  @ManyToOne(() => WorkflowVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_version_id' })
  workflowVersion!: WorkflowVersion;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int' })
  workflowVersionId!: number;

  @ManyToOne(() => WorkflowStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'from_step_id' })
  fromStep!: WorkflowStep;

  @Index()
  @Column({ name: 'from_step_id', type: 'int' })
  fromStepId!: number;

  @ManyToOne(() => WorkflowStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'to_step_id' })
  toStep!: WorkflowStep;

  @Index()
  @Column({ name: 'to_step_id', type: 'int' })
  toStepId!: number;

  @Column({ type: 'varchar', length: 80, nullable: true })
  label?: string | null;
}
