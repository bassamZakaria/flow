import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds phase columns to Task and TaskLifecycleStep, creates phase_attempt
 * table, inserts the new PENDING_DEMO + DEMO step rows for existing tasks,
 * backfills phaseType/attemptNumber on existing step rows, opens initial
 * PhaseAttempt rows based on lifecycleStatus, and drops the unused legacy
 * task_phase / phase_step / task_phase_assignment tables.
 *
 * Idempotent: safe to re-run.
 */
export class AddPhaseToLifecycle1745050000000 implements MigrationInterface {
  name = 'AddPhaseToLifecycle1745050000000';

  private readonly DESIGN_STEPS = [
    'RESEARCH', 'PENDING_DESIGN', 'DESIGN', 'PENDING_DESIGN_REVIEW',
    'DESIGN_REVIEW', 'PENDING_FIX_DESIGN_COMMENTS', 'FIX_DESIGN_COMMENTS',
  ];
  private readonly DEVELOPMENT_STEPS = [
    'PENDING_DEVELOPMENT', 'DEVELOPMENT', 'PENDING_PR_REVIEW',
    'PR_REVIEW', 'PENDING_FIX_REVIEW_COMMENTS', 'FIX_REVIEW_COMMENTS',
  ];

  async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Add task columns
    await queryRunner.query(
      `ALTER TABLE task ADD COLUMN current_phase VARCHAR(16) NOT NULL DEFAULT 'DESIGN'`,
    );
    await queryRunner.query(
      `ALTER TABLE task ADD COLUMN current_dev_attempt INTEGER NOT NULL DEFAULT 1`,
    );

    // 2. Add task_lifecycle_step columns
    await queryRunner.query(
      `ALTER TABLE task_lifecycle_step ADD COLUMN phase_type VARCHAR(16) NOT NULL DEFAULT 'DESIGN'`,
    );
    await queryRunner.query(
      `ALTER TABLE task_lifecycle_step ADD COLUMN attempt_number INTEGER NOT NULL DEFAULT 1`,
    );

    // 3. Create phase_attempt table
    await queryRunner.query(`
      CREATE TABLE phase_attempt (
        id SERIAL PRIMARY KEY,
        uuid VARCHAR(36) NOT NULL UNIQUE,
        task_id INTEGER NOT NULL,
        phase_type VARCHAR(16) NOT NULL,
        attempt_number INTEGER NOT NULL DEFAULT 1,
        started_at TIMESTAMP NOT NULL,
        completed_at TIMESTAMP,
        total_time_minutes INTEGER NOT NULL DEFAULT 0,
        bounced_from_step VARCHAR(40),
        bounced_reason TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT phase_attempt_unique UNIQUE (task_id, phase_type, attempt_number),
        CONSTRAINT fk_phase_attempt_task FOREIGN KEY (task_id) REFERENCES task(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX idx_phase_attempt_task_id ON phase_attempt(task_id)`);

    // 4. Backfill task_lifecycle_step.phase_type from step_key
    for (const step of this.DESIGN_STEPS) {
      await queryRunner.query(
        `UPDATE task_lifecycle_step SET phase_type = 'DESIGN' WHERE step_key = $1`,
        [step],
      );
    }
    for (const step of this.DEVELOPMENT_STEPS) {
      await queryRunner.query(
        `UPDATE task_lifecycle_step SET phase_type = 'DEVELOPMENT' WHERE step_key = $1`,
        [step],
      );
    }
    await queryRunner.query(
      `UPDATE task_lifecycle_step SET phase_type = 'DONE' WHERE step_key = 'DONE'`,
    );

    // 5. Insert PENDING_DEMO and DEMO step rows for existing TASK/BUG tasks
    await queryRunner.query(`
      INSERT INTO task_lifecycle_step (uuid, task_id, step_key, phase_type, attempt_number, status, position, time_spent_minutes, created_at, updated_at)
      SELECT
        gen_random_uuid()::text,
        t.id,
        s.step_key,
        'DEMO',
        1,
        CASE WHEN t.lifecycle_status = 'DONE' THEN 'SKIPPED' ELSE 'TODO' END,
        (SELECT COALESCE(MAX(position), -1) FROM task_lifecycle_step WHERE task_id = t.id) + s."offset",
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM task t
      CROSS JOIN (VALUES ('PENDING_DEMO', 1), ('DEMO', 2)) AS s(step_key, "offset")
      WHERE t.type IN ('TASK', 'BUG')
        AND NOT EXISTS (
          SELECT 1 FROM task_lifecycle_step ls
          WHERE ls.task_id = t.id AND ls.step_key = s.step_key
        )
    `);

    // 6. Backfill task.current_phase from lifecycle_status
    await queryRunner.query(`
      UPDATE task
      SET current_phase = CASE
        WHEN lifecycle_status IN ('PENDING_DEMO', 'DEMO') THEN 'DEMO'
        WHEN lifecycle_status IN ('PENDING_DEVELOPMENT', 'DEVELOPMENT', 'PENDING_PR_REVIEW',
                                  'PR_REVIEW', 'PENDING_FIX_REVIEW_COMMENTS', 'FIX_REVIEW_COMMENTS') THEN 'DEVELOPMENT'
        WHEN lifecycle_status = 'DONE' THEN 'DONE'
        ELSE 'DESIGN'
      END
      WHERE current_phase = 'DESIGN'
    `);

    // 7a. Backfill phase_attempt rows: one per (task, phase) where phase has been entered
    await queryRunner.query(`
      INSERT INTO phase_attempt (uuid, task_id, phase_type, attempt_number, started_at, completed_at, total_time_minutes, created_at, updated_at)
      SELECT
        gen_random_uuid()::text,
        ls.task_id,
        ls.phase_type,
        1,
        COALESCE(MIN(ls.entered_at), CURRENT_TIMESTAMP),
        CASE WHEN t.current_phase = ls.phase_type THEN NULL
             ELSE MAX(ls.completed_at) END,
        COALESCE(SUM(ls.time_spent_minutes), 0),
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM task_lifecycle_step ls
      JOIN task t ON t.id = ls.task_id
      WHERE ls.phase_type IN ('DESIGN', 'DEVELOPMENT', 'DEMO')
        AND ls.attempt_number = 1
        AND EXISTS (
          SELECT 1 FROM task_lifecycle_step ls2
          WHERE ls2.task_id = ls.task_id
            AND ls2.phase_type = ls.phase_type
            AND ls2.attempt_number = 1
            AND ls2.status != 'TODO'
        )
        AND NOT EXISTS (
          SELECT 1 FROM phase_attempt pa
          WHERE pa.task_id = ls.task_id
            AND pa.phase_type = ls.phase_type
            AND pa.attempt_number = 1
        )
      GROUP BY ls.task_id, ls.phase_type, t.current_phase
    `);

    // 7b. Ensure every task has at least a Design PhaseAttempt.
    await queryRunner.query(`
      INSERT INTO phase_attempt (uuid, task_id, phase_type, attempt_number, started_at, completed_at, total_time_minutes, created_at, updated_at)
      SELECT
        gen_random_uuid()::text,
        t.id,
        'DESIGN',
        1,
        t.created_at,
        CASE WHEN t.current_phase = 'DESIGN' THEN NULL ELSE t.created_at END,
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM task t
      WHERE t.type IN ('TASK', 'BUG')
        AND NOT EXISTS (
          SELECT 1 FROM phase_attempt pa
          WHERE pa.task_id = t.id AND pa.phase_type = 'DESIGN'
        )
    `);

    // 8. Drop legacy tables
    await queryRunner.query(`DROP TABLE IF EXISTS task_phase_assignment`);
    await queryRunner.query(`DROP TABLE IF EXISTS phase_step`);
    await queryRunner.query(`DROP TABLE IF EXISTS task_phase`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE task_phase (
        id SERIAL PRIMARY KEY,
        uuid VARCHAR(36) NOT NULL UNIQUE,
        task_id INTEGER NOT NULL,
        phase_type VARCHAR(16) NOT NULL,
        status VARCHAR(16) NOT NULL,
        estimated_total_minutes INTEGER NOT NULL DEFAULT 0,
        started_at TIMESTAMP,
        completed_at TIMESTAMP,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE TABLE phase_step (
        id SERIAL PRIMARY KEY,
        uuid VARCHAR(36) NOT NULL UNIQUE,
        task_phase_id INTEGER NOT NULL,
        step_key VARCHAR(40) NOT NULL,
        assignee_id INTEGER,
        estimated_minutes INTEGER,
        actual_minutes INTEGER,
        position INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(`
      CREATE TABLE task_phase_assignment (
        id SERIAL PRIMARY KEY,
        task_phase_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        role VARCHAR(16) NOT NULL,
        assigned_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await queryRunner.query(
      `DELETE FROM task_lifecycle_step WHERE step_key IN ('PENDING_DEMO', 'DEMO')`,
    );

    await queryRunner.query(`DROP TABLE IF EXISTS phase_attempt`);

    await queryRunner.query(`ALTER TABLE task_lifecycle_step DROP COLUMN attempt_number`);
    await queryRunner.query(`ALTER TABLE task_lifecycle_step DROP COLUMN phase_type`);
    await queryRunner.query(`ALTER TABLE task DROP COLUMN current_dev_attempt`);
    await queryRunner.query(`ALTER TABLE task DROP COLUMN current_phase`);
  }
}
