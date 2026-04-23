import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from './base-deletable.entity';
import { Project } from './project/project.entity';
import { Workspace } from './workspace/workspace.entity';
import { User } from './user/user.entity';

export type ViewType = 'board' | 'list' | 'gantt' | 'calendar';
export type ViewVisibility = 'private' | 'shared';
export type ViewScope = 'project' | 'workspace';

@Entity('saved_view')
@Index(['projectId', 'position'])
@Index(['workspaceId', 'position'])
export class SavedView extends BaseDeletableEntity {
  @ManyToOne(() => Project, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project?: Project | null;

  @Index()
  @Column({ name: 'project_id', type: 'int', nullable: true })
  projectId?: number | null;

  @ManyToOne(() => Workspace, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace?: Workspace | null;

  @Index()
  @Column({ name: 'workspace_id', type: 'int', nullable: true })
  workspaceId?: number | null;

  /** Scope distinguishes per-project views from workspace-wide ("Everything") views. */
  @Column({ type: 'varchar', length: 16, default: 'project' })
  scope!: ViewScope;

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
