import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { ProjectStatus } from '@/common/enums/domain.enums';
import { Workspace } from '../workspace/workspace.entity';
import { Space } from '../space.entity';
import { Folder } from '../folder.entity';
import { User } from '../user/user.entity';

@Entity('project')
export class Project extends BaseDeletableEntity {
  @ManyToOne(() => Workspace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspace_id' })
  workspace!: Workspace;

  @Index()
  @Column({ name: 'workspace_id', type: 'int' })
  workspaceId!: number;

  @ManyToOne(() => Space, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'space_id' })
  space?: Space | null;

  @Index()
  @Column({ name: 'space_id', type: 'int', nullable: true })
  spaceId?: number | null;

  @ManyToOne(() => Folder, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'folder_id' })
  folder?: Folder | null;

  @Index()
  @Column({ name: 'folder_id', type: 'int', nullable: true })
  folderId?: number | null;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  description?: string | null;

  @Index()
  @Column({ type: 'varchar', length: 16 })
  key!: string; // e.g. "DEMO" — used to display task numbers like DEMO-42

  @Column({ type: 'varchar', length: 16, default: '#6366F1' })
  color!: string;

  @Column({ type: 'varchar', length: 16, default: ProjectStatus.Active })
  status!: ProjectStatus;

  @Column({ name: 'default_board_id', type: 'int', nullable: true })
  defaultBoardId?: number | null;

  @Column({ type: 'int', default: 0 })
  taskSequence!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User | null;

  @Column({ name: 'created_by_id', type: 'int', nullable: true })
  createdById?: number | null;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;
}
