import { Column, Entity, Index, JoinColumn, OneToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { User } from '../user/user.entity';

@Entity('user_google_integration')
export class UserGoogleIntegration extends BaseUuidEntity {
  @OneToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Index({ unique: true })
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'text' })
  refreshToken!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  scope?: string | null;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt?: Date | null;

  @Column({ type: 'varchar', length: 320, nullable: true })
  accountEmail?: string | null;
}
