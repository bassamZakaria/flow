import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from './base-deletable.entity';
import { Project } from './project/project.entity';
import { User } from './user/user.entity';

@Entity('saved_view')
export class SavedView extends BaseDeletableEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy?: User | null;

  @Column({ name: 'created_by_id', type: 'int', nullable: true })
  createdById?: number | null;

  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  // Serialized filter/sort/group state as JSON
  @Column({ type: 'text' })
  filters!: string; // JSON string of FilterState

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  icon?: string | null; // lucide icon name

  @Column({ type: 'varchar', length: 10, nullable: true })
  color?: string | null; // hex color
}
