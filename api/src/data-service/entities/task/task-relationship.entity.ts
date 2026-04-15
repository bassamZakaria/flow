import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';
import { User } from '../user/user.entity';

/**
 * Bi-directional link between two related tasks (not a dependency).
 * Stored as a single row: sourceTaskId < targetTaskId by convention to avoid duplicates.
 */
@Entity('task_relationship')
@Unique(['sourceTaskId', 'targetTaskId'])
export class TaskRelationship extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'source_task_id' })
  sourceTask!: Task;

  @Index()
  @Column({ name: 'source_task_id', type: 'int' })
  sourceTaskId!: number;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'target_task_id' })
  targetTask!: Task;

  @Index()
  @Column({ name: 'target_task_id', type: 'int' })
  targetTaskId!: number;

  /** Optional label for the relationship, e.g. "related to", "blocks", "duplicates" */
  @Column({ type: 'varchar', length: 64, nullable: true })
  label?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User | null;

  @Column({ name: 'created_by_id', type: 'int', nullable: true })
  createdById?: number | null;
}
