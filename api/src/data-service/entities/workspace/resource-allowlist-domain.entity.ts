import {
  Column,
  Entity,
  Generated,
  Index,
  Unique,
} from 'typeorm';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { BaseEntity } from '@/data-service/entities/base.entity';

@Entity('resource_allowlist_domain')
@Unique('uq_allowlist_resource_domain', ['resourceType', 'resourceUuid', 'domain'])
@Index('idx_allowlist_resource', ['resourceType', 'resourceUuid'])
export class ResourceAllowlistDomain extends BaseEntity {
  @Column({ type: 'uuid' })
  @Generated('uuid')
  @Index({ unique: true })
  uuid!: string;

  @Column({ name: 'resource_type', type: 'varchar', length: 16 })
  resourceType!: AllowlistResourceType;

  @Column({ name: 'resource_uuid', type: 'varchar', length: 36 })
  resourceUuid!: string;

  @Column({ type: 'varchar', length: 255 })
  domain!: string;
}
