import { BeforeInsert, Column, Index } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { BaseEntity } from './base.entity';

/**
 * BaseEntity + a secondary `uuid` column used as the public-facing identifier.
 * All API routes should look up by UUID, never by integer id.
 */
export abstract class BaseUuidEntity extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 36 })
  uuid!: string;

  @BeforeInsert()
  generateUuid(): void {
    if (!this.uuid) {
      this.uuid = uuidv4();
    }
  }
}
