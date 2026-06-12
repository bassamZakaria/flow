import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReportQueryIndexes1781136100000 implements MigrationInterface {
  name = 'AddReportQueryIndexes1781136100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_task_project_status_deleted" ON "task" ("project_id", "overall_status", "deleted_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_task_status_log_changed_at" ON "task_status_log" ("changed_at", "task_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_time_entry_task_duration" ON "time_entry" ("task_id", "duration_minutes")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_project_status_deleted"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_status_log_changed_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_time_entry_task_duration"`);
  }
}
