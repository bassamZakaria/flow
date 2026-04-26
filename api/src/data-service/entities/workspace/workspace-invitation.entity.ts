import {
  Column,
  CreateDateColumn,
  Entity,
  Generated,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationMode, InvitationStatus } from '@/apps/invitations/invitation-status.enum';
import { Workspace } from './workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';

@Entity('workspace_invitation')
@Index('idx_workspace_invitation_email_status', ['email', 'status'])
export class WorkspaceInvitation {
  @PrimaryGeneratedColumn() id!: number;

  @Column({ type: 'varchar', length: 36 })
  @Generated('uuid')
  @Index({ unique: true })
  uuid!: string;

  @ManyToOne(() => Workspace, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Column({ name: 'workspace_id' })
  workspaceId!: number;

  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 16 })
  role!: WorkspaceRole;

  @Column({ name: 'token_hash', type: 'varchar', length: 128 })
  tokenHash!: string;

  @Column({ name: 'expires_at', type: 'timestamp' })
  expiresAt!: Date;

  @Column({ type: 'varchar', length: 16, default: InvitationStatus.Pending })
  status!: InvitationStatus;

  @Column({ type: 'varchar', length: 16, default: InvitationMode.EmailLink })
  mode!: InvitationMode;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'invited_by_user_id' })
  invitedBy!: User | null;

  @Column({ name: 'invited_by_user_id', nullable: true })
  invitedByUserId!: number | null;

  @Column({ name: 'accepted_at', type: 'timestamp', nullable: true })
  acceptedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt!: Date;
}
