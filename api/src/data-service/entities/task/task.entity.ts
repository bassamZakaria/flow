import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, Unique } from 'typeorm';
import { BaseDeletableEntity } from '../base-deletable.entity';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';
import { Project } from '../project/project.entity';
import { BoardColumn } from '../board/board-column.entity';
import { User } from '../user/user.entity';

@Entity('task')
@Unique(['projectId', 'taskNumber'])
export class Task extends BaseDeletableEntity {
  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project!: Project;

  @Index()
  @Column({ name: 'project_id', type: 'int' })
  projectId!: number;

  @ManyToOne(() => BoardColumn, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'board_column_id' })
  boardColumn?: BoardColumn | null;

  @Index()
  @Column({ name: 'board_column_id', type: 'int', nullable: true })
  boardColumnId?: number | null;

  @Column({ type: 'int' })
  taskNumber!: number; // incremented from project.task_sequence

  @Column({ type: 'varchar', length: 300 })
  title!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'varchar', length: 16, default: TaskType.Task })
  type!: TaskType;

  @Column({ type: 'varchar', length: 16, default: TaskOverallStatus.Todo })
  overallStatus!: TaskOverallStatus;

  @Column({ type: 'int', default: 1 })
  currentDevAttempt!: number;

  @Column({ name: 'cycle_count', type: 'int', default: 0 })
  cycleCount!: number;

  @Index()
  @Column({ name: 'workflow_version_id', type: 'int', nullable: true })
  workflowVersionId?: number | null;

  @Index()
  @Column({ name: 'current_phase_id', type: 'int', nullable: true })
  currentPhaseId?: number | null;

  @Index()
  @Column({ name: 'current_step_id', type: 'int', nullable: true })
  currentStepId?: number | null;

  @Column({ type: 'varchar', length: 16, default: TaskPriority.None })
  priority!: TaskPriority;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL', eager: false })
  @JoinColumn({ name: 'assignee_id' })
  assignee?: User | null;

  @Index()
  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  assigneeId?: number | null;

  @Column({ name: 'all_assignee_ids', type: 'simple-array', nullable: true })
  allAssigneeIds?: string[] | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'creator_id' })
  creator?: User | null;

  @Column({ name: 'creator_id', type: 'int', nullable: true })
  creatorId?: number | null;

  // Sub-list within the project (optional grouping)
  @Index()
  @Column({ name: 'project_list_id', type: 'int', nullable: true })
  projectListId?: number | null;

  @Column({ type: 'timestamp', nullable: true })
  dueDate?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  originalDueDate?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  startDate?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  originalStartDate?: Date | null;

  @Column({ type: 'int', default: 0 })
  estimatedTotalMinutes!: number;

  // Fractional indexing — see docs/architecture.md §11. Postgres `double precision`.
  @Column({ type: 'float', default: 0 })
  position!: number;

  // Optional parent (for Epic → child tasks)
  @ManyToOne(() => Task, (t) => t.children, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'parent_task_id' })
  parentTask?: Task | null;

  @OneToMany(() => Task, (t) => t.parentTask)
  children?: Task[];

  @Index()
  @Column({ name: 'parent_task_id', type: 'int', nullable: true })
  parentTaskId?: number | null;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  externalId?: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  externalSource?: string | null;

  // Read-only fields imported from an external source (e.g. ClickUp custom fields).
  // Compact display shape: [{ name, value }]. Not editable in Flow.
  @Column({ name: 'external_custom_fields', type: 'jsonb', nullable: true })
  externalCustomFields?: Array<{ name: string; value: string }> | null;

  // Recurrence rule — serialized JSON. When set and task transitions to DONE,
  // a clone is spawned with the next scheduled due date.
  //   { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY', interval: number }
  @Column({ type: 'text', nullable: true })
  recurrence?: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  deployedVersion?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  deployedAt?: Date | null;
}
