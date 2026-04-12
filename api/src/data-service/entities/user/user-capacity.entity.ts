import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { User } from './user.entity';
import { Workspace } from '../workspace/workspace.entity';

@Entity('user_capacity')
@Unique(['userId', 'workspaceId'])
export class UserCapacity extends BaseUuidEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @Column({ type: 'float', default: 8 })
  hoursPerDay!: number;

  // JSON-serialized array of { from: ISO date, to: ISO date }
  @Column({ type: 'text', nullable: true })
  daysOff?: string | null;
}
