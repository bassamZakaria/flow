import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { DependencyType } from '@/common/enums/domain.enums';
import { Task } from './task.entity';

@Entity('task_dependency')
@Unique(['predecessorTaskId', 'successorTaskId'])
export class TaskDependency extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'predecessor_task_id' })
  predecessorTask!: Task;

  @Index()
  @Column({ name: 'predecessor_task_id', type: 'int' })
  predecessorTaskId!: number;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'successor_task_id' })
  successorTask!: Task;

  @Index()
  @Column({ name: 'successor_task_id', type: 'int' })
  successorTaskId!: number;

  @Column({ type: 'varchar', length: 24, default: DependencyType.FinishToStart })
  dependencyType!: DependencyType;

  @Column({ type: 'int', default: 0 })
  lagMinutes!: number;
}
