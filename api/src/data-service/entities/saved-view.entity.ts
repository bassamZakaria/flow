import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from './base-deletable.entity';
import { Project } from './project/project.entity';
import { User } from './user/user.entity';

export type ViewType = 'board' | 'list' | 'gantt' | 'calendar';
export type ViewVisibility = 'private' | 'shared';

@Entity('saved_view')
@Index(['projectId', 'position'])
export class SavedView extends BaseDeletableEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner?: User | null;

  @Index()
  @Column({ name: 'owner_id', type: 'int', nullable: true })
  ownerId?: number | null;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 16 })
  viewType!: ViewType;

  @Column({ type: 'text' })
  config!: string;

  @Column({ type: 'varchar', length: 16, default: 'shared' })
  visibility!: ViewVisibility;

  @Column({ type: 'boolean', default: true })
  isPinned!: boolean;

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;

  @Column({ type: 'int', default: 0 })
  position!: number;

  @Column({ type: 'varchar', length: 40, nullable: true })
  icon?: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  color?: string | null;
}
