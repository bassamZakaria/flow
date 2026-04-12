import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { ActivityAction } from '@/common/enums/domain.enums';
import { User } from '../user/user.entity';

@Entity('activity_log')
export class ActivityLog extends BaseUuidEntity {
  @Index()
  @Column({ type: 'varchar', length: 64 })
  entityType!: string;

  @Index()
  @Column({ type: 'int' })
  entityId!: number;

  @Column({ type: 'varchar', length: 32 })
  action!: ActivityAction;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_id' })
  actor?: User | null;

  @Column({ name: 'actor_id', type: 'int', nullable: true })
  actorId?: number | null;

  @Index()
  @Column({ name: 'workspace_id', type: 'int', nullable: true })
  workspaceId?: number | null;

  @Index()
  @Column({ name: 'project_id', type: 'int', nullable: true })
  projectId?: number | null;

  @Column({ type: 'text', nullable: true })
  oldValue?: string | null;

  @Column({ type: 'text', nullable: true })
  newValue?: string | null;

  @Column({ type: 'text', nullable: true })
  metadata?: string | null;
}
