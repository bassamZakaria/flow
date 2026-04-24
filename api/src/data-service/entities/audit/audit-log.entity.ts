import { Column, CreateDateColumn, Entity, Generated, Index, PrimaryGeneratedColumn } from 'typeorm';
import { AuditAction } from '@/common/enums/audit-action.enum';

@Entity('audit_log')
@Index('idx_audit_workspace_created', ['workspaceUuid', 'createdAt'])
@Index('idx_audit_actor_created', ['actorUserUuid', 'createdAt'])
@Index('idx_audit_action_created', ['action', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn() id!: number;

  @Column({ type: 'varchar', length: 36 })
  @Generated('uuid')
  @Index({ unique: true })
  uuid!: string;

  @Column({ name: 'workspace_uuid', type: 'varchar', length: 36, nullable: true })
  workspaceUuid!: string | null;

  @Column({ name: 'actor_user_uuid', type: 'varchar', length: 36, nullable: true })
  actorUserUuid!: string | null;

  @Column({ type: 'varchar', length: 64 })
  action!: AuditAction;

  @Column({ name: 'resource_type', type: 'varchar', length: 32, nullable: true })
  resourceType!: string | null;

  @Column({ name: 'resource_uuid', type: 'varchar', length: 36, nullable: true })
  resourceUuid!: string | null;

  @Column({ type: 'text', nullable: true })
  metadata!: string | null;

  @Column({ name: 'ip_address', type: 'varchar', length: 64, nullable: true })
  ipAddress!: string | null;

  @Column({ name: 'user_agent', type: 'varchar', length: 512, nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
}
