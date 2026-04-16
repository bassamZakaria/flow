import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from '../task/task.entity';
import { TaskPhase } from '../task/task-phase.entity';
import { User } from '../user/user.entity';

@Entity('time_entry')
export class TimeEntry extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @ManyToOne(() => TaskPhase, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'task_phase_id' })
  taskPhase?: TaskPhase | null;

  @Column({ name: 'task_phase_id', type: 'int', nullable: true })
  taskPhaseId?: number | null;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  category?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Column({ type: 'datetime' })
  startTime!: Date;

  @Column({ type: 'datetime', nullable: true })
  endTime?: Date | null; // null = running

  @Column({ type: 'int', nullable: true })
  durationMinutes?: number | null;

  @Column({ type: 'boolean', default: false })
  isManual!: boolean;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;
}
