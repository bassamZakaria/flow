import { Column, Entity, Index } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';

@Entity('user')
export class User extends BaseDeletableEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'varchar', length: 100 })
  firstName!: string;

  @Column({ type: 'varchar', length: 100 })
  lastName!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatarUrl?: string | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  // Platform-wide administrator flag, set deliberately per user. The
  // @SystemAdmin guard grants access when this flag is true OR the user
  // holds OWNER/ADMIN in at least one active (non-soft-deleted) workspace —
  // this column itself is never derived from workspace roles.
  @Column({ name: 'is_system_admin', type: 'boolean', default: false })
  isSystemAdmin!: boolean;

  @Column({ name: 'is_agent', type: 'boolean', default: false })
  isAgent!: boolean;

  @Index('idx_user_invited_at', { where: 'invited_at IS NOT NULL' })
  @Column({ name: 'invited_at', type: 'timestamp', nullable: true })
  invitedAt?: Date | null;

  // ClickUp import bookkeeping
  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;

  // IANA timezone string used to anchor "today" for the daily planner and
  // any user-local rollups. Default 'UTC' until the user picks one.
  @Column({ type: 'varchar', length: 64, default: 'UTC' })
  timezone!: string;

  // GitHub login (lowercased on write). Links a Flow user to PR authors,
  // reviewers, and webhook events. Case-insensitively unique via partial
  // index on LOWER(github_login).
  @Column({ name: 'github_login', type: 'varchar', length: 100, nullable: true })
  githubLogin?: string | null;

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`.trim();
  }
}
