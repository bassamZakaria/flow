import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSavedReportTable1777680000000 implements MigrationInterface {
  name = 'CreateSavedReportTable1777680000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "saved_report" (
        "id" SERIAL PRIMARY KEY,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        "uuid" varchar(36) NOT NULL,
        "workspace_id" int NOT NULL REFERENCES "workspace"("id") ON DELETE CASCADE,
        "owner_id" int NULL REFERENCES "user"("id") ON DELETE SET NULL,
        "key" varchar(64) NOT NULL,
        "name" varchar(200) NOT NULL,
        "params" jsonb NOT NULL DEFAULT '{}'::jsonb
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "idx_saved_report_uuid" ON "saved_report" ("uuid")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_saved_report_workspace_owner" ON "saved_report" ("workspace_id", "owner_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_saved_report_workspace_key" ON "saved_report" ("workspace_id", "key")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "saved_report"`);
  }
}
