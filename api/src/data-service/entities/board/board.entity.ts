import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import { Project } from '../project/project.entity';

@Entity('board')
export class Board extends BaseDeletableEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ type: 'boolean', default: false })
  isDefault!: boolean;
}
