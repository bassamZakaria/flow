import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { BaseEntity as TypeOrmBase } from 'typeorm';
import { Task } from './task.entity';
import { Label } from '../label/label.entity';

@Entity('task_label')
@Unique(['taskId', 'labelId'])
export class TaskLabel extends TypeOrmBase {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @ManyToOne(() => Label, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'label_id' })
  label!: Label;

  @Index()
  @Column({ name: 'label_id', type: 'int' })
  labelId!: number;
}
