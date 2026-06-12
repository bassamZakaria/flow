import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { WorkspaceClickupIntegration } from './workspace-clickup-integration.entity';
import { Project } from '../project/project.entity';
import { TaskOverallStatus } from '@/common/enums/domain.enums';

@Entity('clickup_list_mapping')
@Unique(['integrationId', 'clickupListId'])
export class ClickupListMapping extends BaseUuidEntity {
  @ManyToOne(() => WorkspaceClickupIntegration, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'integration_id' })
  integration!: WorkspaceClickupIntegration;

  @Index()
  @Column({ name: 'integration_id', type: 'int' })
  integrationId!: number;

  @Column({ type: 'varchar', length: 64 })
  clickupListId!: string;

  @Column({ type: 'varchar', length: 255 })
  clickupListName!: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  // { "<clickup status name, lowercased>": TaskOverallStatus }
  @Column({ type: 'jsonb', default: () => `'{}'` })
  statusOverrides!: Record<string, TaskOverallStatus>;
}
