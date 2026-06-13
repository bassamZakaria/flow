import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTaskExternalCustomFields1781200000000 implements MigrationInterface {
  name = 'AddTaskExternalCustomFields1781200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task" ADD COLUMN IF NOT EXISTS "external_custom_fields" jsonb NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "task" DROP COLUMN IF EXISTS "external_custom_fields"`);
  }
}
