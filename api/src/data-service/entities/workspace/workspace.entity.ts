import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { User } from '../user/user.entity';

@Entity('workspace')
export class Workspace extends BaseDeletableEntity {
  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 60 })
  slug!: string;

  @Column({ type: 'varchar', length: 16, default: '#6366F1' })
  color!: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  icon?: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', eager: false })
  @JoinColumn({ name: 'owner_id' })
  owner!: User;

  @Column({ name: 'owner_id', type: 'int' })
  ownerId!: number;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;

  // Used by the daily planner to compute "available minutes today" when the
  // user has no per-member working-hours override (per-member override is
  // future work).
  @Column({ name: 'default_workday_minutes', type: 'int', default: 480 })
  defaultWorkdayMinutes!: number;
}
