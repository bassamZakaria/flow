import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowVersion } from './workflow-version.entity';
import { WorkflowStep } from './workflow-step.entity';

@Entity('workflow_dependency')
@Unique(['blockerStepId', 'blockedStepId'])
export class WorkflowDependency extends BaseUuidEntity {
  @ManyToOne(() => WorkflowVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_version_id' })
  workflowVersion!: WorkflowVersion;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int' })
  workflowVersionId!: number;

  @ManyToOne(() => WorkflowStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocker_step_id' })
  blockerStep!: WorkflowStep;

  @Index()
  @Column({ name: 'blocker_step_id', type: 'int' })
  blockerStepId!: number;

  @ManyToOne(() => WorkflowStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'blocked_step_id' })
  blockedStep!: WorkflowStep;

  @Index()
  @Column({ name: 'blocked_step_id', type: 'int' })
  blockedStepId!: number;
}
