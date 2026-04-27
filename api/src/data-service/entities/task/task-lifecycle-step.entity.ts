import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { LifecycleStepStatus } from '@/common/enums/domain.enums';
import { Task } from './task.entity';
import { User } from '../user/user.entity';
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

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee?: User | null;

  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  assigneeId?: number | null;

  @Column({ type: 'int', nullable: true })
  estimatedMinutes?: number | null;

  @Column({ type: 'int', default: 0 })
  timeSpentMinutes!: number;

  @Column({ type: 'timestamp', nullable: true })
  enteredAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;
}
