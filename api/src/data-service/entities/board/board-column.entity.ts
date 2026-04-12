import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { BaseUuidEntity } from '../base-uuid.entity';
import { Board } from './board.entity';

@Entity('board_column')
export class BoardColumn extends BaseUuidEntity {
  @ManyToOne(() => Board, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'board_id' })
  board!: Board;

  @Index()
  @Column({ name: 'board_id', type: 'int' })
  boardId!: number;

  @Column({ type: 'varchar', length: 60 })
  name!: string;

  @Column({ type: 'varchar', length: 16, default: '#94A3B8' })
  color!: string;

  @Column({ type: 'int', default: 0 })
  position!: number;

  @Column({ type: 'int', nullable: true })
  wipLimit?: number | null;
}
