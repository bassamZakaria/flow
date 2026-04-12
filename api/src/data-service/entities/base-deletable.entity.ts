import { DeleteDateColumn } from 'typeorm';
import { BaseUuidEntity } from './base-uuid.entity';

/**
 * BaseUuidEntity + soft-delete via `deletedAt`. Use TypeORM's soft-delete /
 * withDeleted query options to reach deleted rows when needed.
 */
export abstract class BaseDeletableEntity extends BaseUuidEntity {
  @DeleteDateColumn({ nullable: true })
  deletedAt?: Date | null;
}
