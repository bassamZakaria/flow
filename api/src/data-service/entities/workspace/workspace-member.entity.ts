import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { User } from '../user/user.entity';
import { Workspace } from './workspace.entity';

@Entity('workspace_member')
@Unique(['workspaceId', 'userId'])
export class WorkspaceMember extends BaseUuidEntity {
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

  @Column({ type: 'varchar', length: 16, default: WorkspaceRole.Member })
  role!: WorkspaceRole;
}
