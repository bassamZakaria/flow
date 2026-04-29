import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Project } from '../project/project.entity';
import { User } from '../user/user.entity';
import { DemoSessionTask } from './demo-session-task.entity';

@Entity('demo_session')
export class DemoSession extends BaseUuidEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @Column({ type: 'varchar', length: 200 })
  title!: string;

  @Index()
  @Column({ name: 'held_at', type: 'timestamp' })
  heldAt!: Date;

  @Column({ name: 'total_duration_minutes', type: 'int' })
  totalDurationMinutes!: number;

  @Column({ name: 'session_note', type: 'text', nullable: true })
  sessionNote?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'concluded_by_id' })
  concludedBy?: User | null;

  @Column({ name: 'concluded_by_id', type: 'int', nullable: true })
  concludedById?: number | null;

  @Column({ name: 'concluded_at', type: 'timestamp' })
  concludedAt!: Date;

  @OneToMany(() => DemoSessionTask, (t) => t.demoSession)
  tasks!: DemoSessionTask[];
}
