import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';
import { Task } from './task.entity';
import { WorkflowStep } from '../workflow/workflow-step.entity';

@Entity('task_lifecycle_step')
export class TaskLifecycleStep extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @ManyToOne(() => WorkflowStep, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workflow_step_id' })
  workflowStep!: WorkflowStep;

  @Index()
  @Column({ name: 'workflow_step_id', type: 'int' })
  workflowStepId!: number;

  @Column({ type: 'int', default: 1 })
  attemptNumber!: number;

  @Column({ type: 'varchar', length: 16, default: LifecycleStepStatus.Todo })
  status!: LifecycleStepStatus;

  @Column({ type: 'int', default: 0 })
  position!: number;

  // Multi-assignee. Stored as comma-separated numeric user ids (TypeORM's
  // 'simple-array' encoding), matching the shape of Task.allAssigneeIds.
  @Column({ name: 'assignee_ids', type: 'simple-array', nullable: true })
  assigneeIds?: string[] | null;

  @Column({ type: 'int', nullable: true })
  estimatedMinutes?: number | null;

  @Column({ type: 'int', default: 0 })
  timeSpentMinutes!: number;

  @Column({ type: 'timestamp', nullable: true })
  enteredAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;
}
