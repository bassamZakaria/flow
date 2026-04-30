import {
  Column, Entity, Generated, Index, ManyToOne, JoinColumn, Unique,
} from 'typeorm';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';
import { BaseEntity } from '@/data-service/entities/base.entity';
import { Workspace } from './workspace.entity';

@Entity('role_permission')
@Unique('uq_role_permission', ['workspace', 'role', 'permissionKey'])
export class RolePermission extends BaseEntity {
  @Column({ type: 'uuid' })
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
}
