import { BaseEntity as TypeOrmBaseEntity, CreateDateColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * BaseEntity — auto-increment integer PK + createdAt/updatedAt.
 *
 * Note: docs/architecture.md §4 calls for `bigint` PKs. SQLite stores them as INTEGER
 * anyway, and TypeORM's `bigint` returns strings which bloats the service
 * layer. We use plain int for MVP; switch to bigint when we migrate to Postgres.
 */
export abstract class BaseEntity extends TypeOrmBaseEntity {
  @PrimaryGeneratedColumn()
  id!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
