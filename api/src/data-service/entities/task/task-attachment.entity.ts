import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Task } from './task.entity';
import { User } from '../user/user.entity';

@Entity('task_attachment')
export class TaskAttachment extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploadedBy?: User | null;

  @Column({ name: 'uploaded_by_id', type: 'int', nullable: true })
  uploadedById?: number | null;

  @Column({ type: 'varchar', length: 255 })
  fileName!: string;

  @Column({ type: 'varchar', length: 1024 })
  fileUrl!: string;

  @Column({ type: 'int' })
  fileSize!: number;

  @Column({ type: 'varchar', length: 128 })
  mimeType!: string;
}
