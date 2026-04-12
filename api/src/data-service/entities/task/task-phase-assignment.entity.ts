import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { PhaseAssignmentRole } from '@/common/enums/domain.enums';
import { TaskPhase } from './task-phase.entity';
import { User } from '../user/user.entity';

@Entity('task_phase_assignment')
export class TaskPhaseAssignment extends BaseUuidEntity {
  @ManyToOne(() => TaskPhase, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_phase_id' })
  taskPhase!: TaskPhase;

  @Index()
  @Column({ name: 'task_phase_id', type: 'int' })
  taskPhaseId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 16, default: PhaseAssignmentRole.Assignee })
  role!: PhaseAssignmentRole;

  @CreateDateColumn({ name: 'assigned_at' })
  assignedAt!: Date;
}
