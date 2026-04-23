import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { SquadRole } from '@/common/enums/domain.enums';
import { User } from '../user/user.entity';
import { Squad } from './squad.entity';

@Entity('squad_member')
@Unique(['squadId', 'userId'])
export class SquadMember extends BaseUuidEntity {
  @ManyToOne(() => Squad, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'squad_id' })
  squad!: Squad;

  @Index()
  @Column({ name: 'squad_id', type: 'int' })
  squadId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index()
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 16, default: SquadRole.Member })
  role!: SquadRole;

  @Column({ name: 'capacity_percent', type: 'int', default: 100 })
  capacityPercent!: number;
}
