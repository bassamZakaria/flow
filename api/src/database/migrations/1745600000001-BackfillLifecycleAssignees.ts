import { MigrationInterface, QueryRunner } from 'typeorm';

const PENDING_STEP_KEYS = [
  'PENDING_DESIGN',
  'PENDING_DESIGN_REVIEW',
  'PENDING_FIX_DESIGN_COMMENTS',
  'PENDING_DEVELOPMENT',
  'PENDING_PR_REVIEW',
  'PENDING_FIX_REVIEW_COMMENTS',
  'PENDING_DEMO',
  'PENDING_DEPLOYMENT',
];

export class BackfillLifecycleAssignees1745600000001 implements MigrationInterface {
  name = 'BackfillLifecycleAssignees1745600000001';

  public async up(q: QueryRunner): Promise<void> {
    const pendingIn = PENDING_STEP_KEYS.map((k) => `'${k}'`).join(',');
    await q.query(`
      UPDATE task_lifecycle_step AS s
      SET assignee_id = t.assignee_id
      FROM task t
      WHERE s.task_id = t.id
        AND s.assignee_id IS NULL
        AND t.assignee_id IS NOT NULL
        AND s.step_key NOT IN (${pendingIn})
    `);
  }

  public async down(): Promise<void> {
    // Intentionally no-op: cannot reliably distinguish backfilled from real values.
  }
}
