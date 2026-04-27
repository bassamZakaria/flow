import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowTransitionKind } from '@/common/enums/workflow.enums';
import { WorkflowVersion } from './workflow-version.entity';
import { WorkflowStep } from './workflow-step.entity';

@Entity('workflow_transition')
export class WorkflowTransition extends BaseUuidEntity {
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

  @Column({ type: 'varchar', length: 16, default: WorkflowTransitionKind.Forward })
  kind!: WorkflowTransitionKind;

  @Column({ type: 'varchar', length: 80, nullable: true })
  label?: string | null;

  @Column({ type: 'jsonb', nullable: true })
  condition?: Record<string, unknown> | null;
}
