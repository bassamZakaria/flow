import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds all_assignee_ids column to store denormalized assignee list.
 * Idempotent — safe to re-run against partially-applied databases.
 */
export class AddTaskAllAssigneeIds1745600000000 implements MigrationInterface {
  name = 'AddTaskAllAssigneeIds1745600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const taskCol = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'task' AND column_name = 'all_assignee_ids'`,
    );
    if (!taskCol || taskCol.length === 0) {
      await queryRunner.query(
        `ALTER TABLE "task" ADD COLUMN "all_assignee_ids" text NULL`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "task" DROP COLUMN IF EXISTS "all_assignee_ids"`);
  }
}
