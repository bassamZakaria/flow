import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { User } from '../user/user.entity';

export enum VacationType {
  Vacation = 'VACATION',
  Sick = 'SICK',
  Personal = 'PERSONAL',
  Unpaid = 'UNPAID',
}

export enum VacationStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
  Cancelled = 'CANCELLED',
}

export enum GoogleSyncStatus {
  None = 'NONE',
  Pending = 'PENDING',
  Synced = 'SYNCED',
  Failed = 'FAILED',
}

@Entity('vacation_request')
export class VacationRequest extends BaseUuidEntity {
  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requester_id' })
  requester!: User;

  @Index()
  @Column({ name: 'requester_id', type: 'int' })
  requesterId!: number;

  @Column({ type: 'varchar', length: 20 })
  type!: VacationType;

  @Column({ type: 'varchar', length: 20, default: VacationStatus.Pending })
  status!: VacationStatus;

  @Column({ type: 'date' })
  startDate!: string;

  @Column({ type: 'date' })
  endDate!: string;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  reason?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'decided_by_id' })
  decidedBy?: User | null;

  @Column({ name: 'decided_by_id', type: 'int', nullable: true })
  decidedById?: number | null;

  @Column({ type: 'timestamp', nullable: true })
  decidedAt?: Date | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  decisionNote?: string | null;

  @Column({ type: 'varchar', length: 20, default: GoogleSyncStatus.None })
  googleSyncStatus!: GoogleSyncStatus;

  @Column({ type: 'varchar', length: 128, nullable: true })
  googleEventId?: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  googleSyncError?: string | null;
}
