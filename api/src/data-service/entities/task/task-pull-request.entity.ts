import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';

export enum PullRequestStatus {
  Open = 'OPEN',
  Merged = 'MERGED',
  Closed = 'CLOSED',
}

@Entity('task_pull_request')
export class TaskPullRequest extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ type: 'varchar', length: 500 })
  url!: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  title?: string | null;

  @Column({ type: 'int' })
  number!: number;

  @Column({ type: 'varchar', length: 200 })
  repo!: string;

  @Column({ type: 'varchar', length: 16, default: PullRequestStatus.Open })
  status!: PullRequestStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  author?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  mergedAt?: Date | null;
}
