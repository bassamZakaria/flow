import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { User } from '../user/user.entity';

export type NotificationType =
  | 'MENTION'
  | 'COMMENT_ON_WATCHED'
  | 'ASSIGNED_TO_ME'
  | 'STATUS_CHANGED_ON_WATCHED'
  | 'WATCHER_ADDED'
  | 'TASK_REMINDER'
  | 'TIMER_POMODORO_BREAK';

/**
 * Per-user notification entry. One row per recipient so `readAt` can be tracked
 * individually. Kept lightweight — the UI fetches enough context via
 * (entityType, entityUuid, payload) without joining back to tasks.
 */
@Entity('notification')
@Index(['recipientId', 'readAt'])
@Index(['recipientId', 'createdAt'])
export class Notification extends BaseDeletableEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_id' })
  recipient!: User;

  @Column({ name: 'recipient_id', type: 'int' })
  recipientId!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor?: User | null;

  @Column({ name: 'actor_id', type: 'int', nullable: true })
  actorId?: number | null;

  @Column({ type: 'varchar', length: 40 })
  type!: NotificationType;

  @Column({ type: 'varchar', length: 32, default: 'task' })
  entityType!: string;

  @Column({ name: 'entity_id', type: 'int', nullable: true })
  entityId?: number | null;

  @Column({ name: 'entity_uuid', type: 'varchar', length: 36, nullable: true })
  entityUuid?: string | null;

  @Column({ name: 'project_id', type: 'int', nullable: true })
  projectId?: number | null;

  @Column({ name: 'project_uuid', type: 'varchar', length: 36, nullable: true })
  projectUuid?: string | null;

  @Column({ type: 'text', nullable: true })
  payload?: string | null;

  @Column({ name: 'read_at', type: 'timestamp', nullable: true })
  readAt?: Date | null;
}
