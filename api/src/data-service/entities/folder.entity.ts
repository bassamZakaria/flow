import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from './base-deletable.entity';
import { Space } from './space.entity';

@Entity('folder')
export class Folder extends BaseDeletableEntity {
  @ManyToOne(() => Space, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'space_id' })
  space!: Space;

  @Index()
  @Column({ name: 'space_id', type: 'int' })
  spaceId!: number;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Column({ type: 'int', default: 0 })
  position!: number;
}
