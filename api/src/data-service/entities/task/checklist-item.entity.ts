import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { TaskChecklist } from './task-checklist.entity';
import { User } from '../user/user.entity';

@Entity('checklist_item')
export class ChecklistItem extends BaseUuidEntity {
  @ManyToOne(() => TaskChecklist, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'checklist_id' })
  checklist!: TaskChecklist;

  @Index()
  @Column({ name: 'checklist_id', type: 'int' })
  checklistId!: number;

  @Column({ type: 'varchar', length: 500 })
  name!: string;

  @Column({ type: 'boolean', default: false })
  resolved!: boolean;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assignee_id' })
  assignee?: User | null;

  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  assigneeId?: number | null;

  @Column({ type: 'int', default: 0 })
  position!: number;
}
