import { BaseEntity as TypeOrmBaseEntity, CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * BaseEntity — auto-increment integer PK + createdAt/updatedAt.
 *
 * Uses Postgres `serial` (int4). Switch to `bigserial` when row counts approach
 * 2^31; TypeORM returns bigserial as strings, which is the trade-off.
 */
export abstract class BaseEntity extends TypeOrmBaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
