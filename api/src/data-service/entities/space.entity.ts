import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from './base-deletable.entity';
import { Workspace } from './workspace/workspace.entity';

@Entity('space')
export class Space extends BaseDeletableEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 16, default: '#6366F1' })
  color!: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  icon?: string | null;

  @Column({ type: 'int', default: 0 })
  position!: number;
}
