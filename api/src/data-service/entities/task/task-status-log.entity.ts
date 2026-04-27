import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';
import { User } from '../user/user.entity';

@Entity('task_status_log')
export class TaskStatusLog extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ name: 'from_workflow_step_id', type: 'int', nullable: true })
  fromWorkflowStepId?: number | null;

  @Column({ name: 'to_workflow_step_id', type: 'int', nullable: true })
  toWorkflowStepId?: number | null;

  @Column({ type: 'int', nullable: true })
  durationMinutes?: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor?: User | null;

  @Column({ name: 'actor_id', type: 'int', nullable: true })
  actorId?: number | null;

  @Column({ type: 'timestamp' })
  changedAt!: Date;
}
