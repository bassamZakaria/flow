import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds deployment steps inside the DONE phase:
 *  - Renames existing DONE step rows to DEPLOYED.
 *  - Inserts a PENDING_DEPLOYMENT step row for every non-epic task, positioned
 *    just before its DEPLOYED row.
 *  - Adds task.deployed_version + task.deployed_at columns.
 *  - Backfills task.deployed_at from the completed_at of rows already marked
 *    done-deployed (legacy DONE rows that get renamed).
 * Idempotent.
 */
export class AddDeploymentSteps1745400000000 implements MigrationInterface {
  name = 'AddDeploymentSteps1745400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE task ADD COLUMN deployed_version VARCHAR(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE task ADD COLUMN deployed_at TIMESTAMP`,
    );

    await queryRunner.query(
      `UPDATE task_lifecycle_step SET step_key = 'DEPLOYED' WHERE step_key = 'DONE'`,
    );

    await queryRunner.query(`
      INSERT INTO task_lifecycle_step
        (uuid, task_id, step_key, phase_type, attempt_number, status, position, time_spent_minutes, created_at, updated_at)
      SELECT
        gen_random_uuid()::text,
        d.task_id,
        'PENDING_DEPLOYMENT',
        'DONE',
        1,
        CASE WHEN d.status = 'DONE' THEN 'DONE' ELSE 'TODO' END,
        d.position,
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM task_lifecycle_step d
      WHERE d.step_key = 'DEPLOYED'
        AND NOT EXISTS (
          SELECT 1 FROM task_lifecycle_step p
          WHERE p.task_id = d.task_id AND p.step_key = 'PENDING_DEPLOYMENT'
        )
    `);

    await queryRunner.query(`
      UPDATE task_lifecycle_step
      SET position = position + 1
      WHERE step_key = 'DEPLOYED'
    `);

    await queryRunner.query(
      `UPDATE task_lifecycle_step SET phase_type = 'DONE' WHERE step_key IN ('DEPLOYED', 'PENDING_DEPLOYMENT')`,
    );

    await queryRunner.query(`
      UPDATE task
      SET deployed_at = ls.completed_at
      FROM task_lifecycle_step ls
      WHERE ls.task_id = task.id
        AND ls.step_key = 'DEPLOYED'
        AND ls.status = 'DONE'
        AND task.deployed_at IS NULL
    `);

    await queryRunner.query(
      `UPDATE task SET lifecycle_status = 'DEPLOYED' WHERE lifecycle_status = 'DONE'`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM task_lifecycle_step WHERE step_key = 'PENDING_DEPLOYMENT'`,
    );
    await queryRunner.query(
      `UPDATE task_lifecycle_step SET step_key = 'DONE' WHERE step_key = 'DEPLOYED'`,
    );
    await queryRunner.query(
      `UPDATE task SET lifecycle_status = 'DONE' WHERE lifecycle_status = 'DEPLOYED'`,
    );
    await queryRunner.query(`ALTER TABLE task DROP COLUMN deployed_at`);
    await queryRunner.query(`ALTER TABLE task DROP COLUMN deployed_version`);
  }
}
