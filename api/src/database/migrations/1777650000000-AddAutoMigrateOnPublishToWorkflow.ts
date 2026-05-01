import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAutoMigrateOnPublishToWorkflow1777650000000 implements MigrationInterface {
  name = 'AddAutoMigrateOnPublishToWorkflow1777650000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "workflow" ADD COLUMN IF NOT EXISTS "auto_migrate_on_publish" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "workflow" DROP COLUMN "auto_migrate_on_publish"`);
  }
}
