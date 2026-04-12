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

  // ClickUp import bookkeeping
  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;

  get fullName(): string {
    return `${this.firstName} ${this.lastName}`.trim();
  }
}
