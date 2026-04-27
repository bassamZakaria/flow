import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkflowStepBehavior } from '@/common/enums/workflow.enums';
import { WorkflowVersion } from './workflow-version.entity';
import { WorkflowPhase } from './workflow-phase.entity';

@Entity('workflow_step')
export class WorkflowStep extends BaseUuidEntity {
  @ManyToOne(() => WorkflowVersion, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_version_id' })
  workflowVersion!: WorkflowVersion;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int' })
  workflowVersionId!: number;

  @ManyToOne(() => WorkflowPhase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_phase_id' })
  workflowPhase!: WorkflowPhase;

  @Index()
  @Column({ name: 'workflow_phase_id', type: 'int' })
  workflowPhaseId!: number;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ name: 'behavior_kind', type: 'varchar', length: 32, default: WorkflowStepBehavior.Plain })
  behaviorKind!: WorkflowStepBehavior;

  @Column({ type: 'int', default: 0 })
  position!: number;

  @Column({ name: 'default_estimated_minutes', type: 'int', nullable: true })
  defaultEstimatedMinutes?: number | null;

  @Column({ name: 'default_assignee_role', type: 'varchar', length: 64, nullable: true })
  defaultAssigneeRole?: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  config!: Record<string, unknown>;

  @Column({ name: 'canvas_x', type: 'float', nullable: true })
  canvasX?: number | null;

  @Column({ name: 'canvas_y', type: 'float', nullable: true })
  canvasY?: number | null;
}
