import {
  Column, CreateDateColumn, Entity, Generated, Index, ManyToOne,
  PrimaryGeneratedColumn, UpdateDateColumn, JoinColumn, Unique,
} from 'typeorm';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { Workspace } from './workspace.entity';

@Entity('role_permission')
@Unique('uq_role_permission', ['workspace', 'role', 'permissionKey'])
export class RolePermission {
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

  @Column({ type: 'varchar', length: 16 })
  role!: WorkspaceRole;

  @Column({ name: 'permission_key', type: 'varchar', length: 64 })
  permissionKey!: PermissionKey;

  @Column({ type: 'boolean', default: false })
  enabled!: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt!: Date;
}
