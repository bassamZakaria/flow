import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { DemoSession } from './demo-session.entity';
import { Task } from '../task/task.entity';
import { TimeEntry } from '../time-tracking/time-entry.entity';
import { TaskComment } from '../task/task-comment.entity';

@Entity('demo_session_task')
@Unique('UQ_demo_session_task_session_task', ['demoSessionId', 'taskId'])
export class DemoSessionTask extends BaseUuidEntity {
  @ManyToOne(() => DemoSession, (s) => s.tasks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'demo_session_id' })
  demoSession!: DemoSession;

  @Index()
  @Column({ name: 'demo_session_id', type: 'int' })
  demoSessionId!: number;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ name: 'duration_minutes', type: 'int' })
  durationMinutes!: number;

  @Column({ name: 'task_note', type: 'text', nullable: true })
  taskNote?: string | null;

  @ManyToOne(() => TimeEntry, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'time_entry_id' })
  timeEntry?: TimeEntry | null;

  @Column({ name: 'time_entry_id', type: 'int', nullable: true })
  timeEntryId?: number | null;

  @ManyToOne(() => TaskComment, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'task_comment_id' })
  taskComment?: TaskComment | null;

  @Column({ name: 'task_comment_id', type: 'int', nullable: true })
  taskCommentId?: number | null;
}
