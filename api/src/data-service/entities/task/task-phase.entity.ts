import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { AnyPhaseStatus, DesignStatus, DevStatus, PhaseType } from '@/common/enums/domain.enums';
import { Task } from './task.entity';

@Entity('task_phase')
@Unique(['taskId', 'phaseType'])
export class TaskPhase extends BaseUuidEntity {
  @ManyToOne(() => Task, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'task_id' })
  task!: Task;

  @Index()
  @Column({ name: 'task_id', type: 'int' })
  taskId!: number;

  @Column({ type: 'varchar', length: 16 })
  phaseType!: PhaseType;

  // Persisted as string — validated per phase type in service layer.
  @Column({ type: 'varchar', length: 40, default: DesignStatus.Idle })
  status!: AnyPhaseStatus;

  @Column({ type: 'int', default: 0 })
  estimatedTotalMinutes!: number;

  @Column({ type: 'timestamp', nullable: true })
  startedAt?: Date | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date | null;

  // ---------- helpers ----------
  static initialStatus(phaseType: PhaseType): AnyPhaseStatus {
    return phaseType === PhaseType.Design ? DesignStatus.Idle : DevStatus.Idle;
  }
}
