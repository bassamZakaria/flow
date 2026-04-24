import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropTaskAssigneeTable1745700000000 implements MigrationInterface {
  name = 'DropTaskAssigneeTable1745700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "task_assignee"`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "task_assignee" (
        "id" SERIAL PRIMARY KEY,
        "uuid" uuid NOT NULL DEFAULT gen_random_uuid(),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP NULL,
        "task_id" integer NOT NULL,
        "user_id" integer NOT NULL,
        CONSTRAINT "UQ_task_assignee_task_user" UNIQUE ("task_id", "user_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_task_assignee_task_id" ON "task_assignee" ("task_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_task_assignee_user_id" ON "task_assignee" ("user_id")`,
    );
  }
}
