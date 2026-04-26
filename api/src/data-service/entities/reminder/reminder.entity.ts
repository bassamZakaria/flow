import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { Task } from '../task/task.entity';
import { User } from '../user/user.entity';

/**
 * A user's reminder about a task at a specific time. `firedAt` is set once the
 * scheduler has emitted a notification for this row, preventing double-fires.
 */
@Entity('reminder')
@Index(['triggerAt', 'firedAt'])
@Index(['userId', 'firedAt'])
export class Reminder extends BaseDeletableEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ name: 'task_uuid', type: 'varchar', length: 36 })
  taskUuid!: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ name: 'trigger_at', type: 'timestamp' })
  triggerAt!: Date;

  @Column({ name: 'fired_at', type: 'timestamp', nullable: true })
  firedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  note?: string | null;
}
