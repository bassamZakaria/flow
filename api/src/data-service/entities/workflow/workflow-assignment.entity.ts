import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Project } from '../project/project.entity';
import { Workflow } from './workflow.entity';
import { WorkflowVersion } from './workflow-version.entity';
import { User } from '../user/user.entity';

@Entity('workflow_assignment')
@Unique(['projectId'])
export class WorkflowAssignment extends BaseUuidEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @ManyToOne(() => Workflow, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workflow_id' })
  workflow!: Workflow;

  @Index()
  @Column({ name: 'workflow_id', type: 'int' })
  workflowId!: number;

  @ManyToOne(() => WorkflowVersion, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'workflow_version_id' })
  workflowVersion!: WorkflowVersion;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int' })
  workflowVersionId!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_by_id' })
  assignedBy?: User | null;

  @Index()
  @Column({ name: 'assigned_by_id', type: 'int', nullable: true })
  assignedById?: number | null;
}
