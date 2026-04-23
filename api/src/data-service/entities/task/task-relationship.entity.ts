import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';
import { User } from '../user/user.entity';

export type TaskRelationshipKind = 'RELATES_TO' | 'DUPLICATES';

/**
 * Bi-directional link between two related tasks (not a dependency).
 * Stored as a single row: sourceTaskId < targetTaskId by convention to avoid duplicates.
 */
@Entity('task_relationship')
@Unique(['sourceTaskId', 'targetTaskId', 'kind'])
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

  /** Typed relationship kind. RELATES_TO for generic links, DUPLICATES for "is a duplicate of". */
  @Column({ type: 'varchar', length: 32, default: 'RELATES_TO' })
  kind!: TaskRelationshipKind;

  /** Optional free-form note on the relationship, e.g. "same root cause". */
  @Column({ type: 'varchar', length: 64, nullable: true })
  label?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User | null;

  @Column({ name: 'created_by_id', type: 'int', nullable: true })
  createdById?: number | null;
}
