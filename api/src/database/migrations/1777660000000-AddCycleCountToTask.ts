import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCycleCountToTask1777660000000 implements MigrationInterface {
  name = 'AddCycleCountToTask1777660000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task" ADD COLUMN IF NOT EXISTS "cycle_count" int NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "task" DROP COLUMN IF EXISTS "cycle_count"`);
  }
}
