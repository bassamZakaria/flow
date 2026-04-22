import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Workspace } from '../workspace/workspace.entity';
import { User } from '../user/user.entity';

@Entity('standup_manual_entry')
@Unique(['workspaceId', 'userId', 'reportDate'])
export class StandupManualEntry extends BaseUuidEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Index()
  @Column({ type: 'varchar', length: 10 })
  reportDate!: string;

  @Column({ type: 'text', default: '' })
  yesterday!: string;

  @Column({ type: 'text', default: '' })
  today!: string;

  @Column({ type: 'text', default: '' })
  blockers!: string;
}
